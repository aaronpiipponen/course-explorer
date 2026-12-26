/**
 * The one catalogue and structure matcher between an extracted study plan and the served official
 * content.
 *
 * One catalogue read supplies exact course codes, exact module codes and names, the stored module
 * versions and the version-to-group identity. Structure reports are read in batches through the
 * ordinary cached owner, and only canonical known identities reach the network. A captured course
 * resolves by exact code. A module resolves by its exact version identity, then by exact code and
 * exact Finnish-or-English name inside its resolved parent's direct-child scope. A coded nested
 * module with a resolved parent and no scoped match resolves to the catalogue group its exact code
 * names when that code names one group, and an ambiguous code names its candidates. A neutral plan
 * keeps an unresolved top-level module as a null-identity placeholder named as omitted. The Sisu
 * plan print supplies positioned rows: a module row whose exact code names one degree programme
 * starts a top-level programme at the print's left margin or with no open frame, and any coded
 * module row with no open frame starts a top-level entry that resolves to its degree programme or
 * the one catalogue group its exact code names and otherwise becomes a null-identity placeholder
 * named as omitted, so a non-degree root or an unserved code degrades to that entry. Unmatched
 * items stay in the plan as null-identity placeholders with transient issues, so the placement owner
 * decides their outcome. A print with no module rows, a course row with no code or no open frame,
 * or rows that yield no top-level entry fails with `Invalid Sisu PDF plan`. The step writes nothing.
 */
import {
  acceptOperationIdentity,
  cancellationError,
} from "../../app/cachedRead";
import type { ReadCache } from "../../app/readCache";
import type {
  CatalogueModule,
  CatalogueReport,
  StudyStructureReport,
  StructureModule,
  StructureRule,
} from "../../api/types";
import { readCachedCatalogue } from "../../shared/course/catalogue";
import { readCachedStudyStructures } from "../structure/structureReads";
import {
  type ImportIssue,
  type ImportIssueCandidate,
  type ExtractedItem,
  type ExtractedModule,
  type ExtractedPlan,
  type ImportedItem,
  type ImportedModule,
  type ImportedPlan,
  type ExtractedCourse,
} from "./plan";
import { sameOfficialName } from "./names";
import {
  INDENT_TOLERANCE,
  INVALID_SISU_PDF_PLAN,
  type SisuPdfRow,
} from "./pdfRows";
import type { ExtractedPdfRows } from "./pdfPlan";

const DEGREE_PROGRAMME = "DegreeProgramme";
const INVALID_PLAN_FILE = "Invalid plan file";

/** One exact module candidate of the served catalogue. */
type CatalogueModuleCandidate = CatalogueModule & { group_id: string };

/** Exact catalogue lookups built once from the one catalogue read. */
type CatalogueIndex = {
  coursesByCode: Map<string, Set<string>>;
  modulesByCode: Map<string, Set<string>>;
  modulesByGroup: Map<string, readonly CatalogueModuleCandidate[]>;
  modulesByVersion: Map<string, string>;
};

/** One walk's plan, issues, newly needed report roots and whether it recorded a sole selection. */
type WalkResult = {
  plan: ImportedPlan;
  issues: ImportIssue[];
  neededRoots: string[];
  recordedSelection: boolean;
};

/** The loaded official content one walk reads. */
type WalkContext = {
  index: CatalogueIndex;
  catalogue: CatalogueReport;
  tree: ReadonlyMap<string, StructureModule>;
  selections: Record<string, string>;
  unavailable: ReadonlySet<string>;
  selectionRequired: ReadonlySet<string>;
};

/** Return the display name of one official module summary. */
function moduleName(module: {
  name_fi: string | null;
  name_en: string | null;
}): string {
  return module.name_fi ?? module.name_en ?? "";
}

/** Add one value to the set a map holds under one exact key. */
function addTo<K>(map: Map<K, Set<string>>, key: K, value: string): void {
  const held = map.get(key);
  if (held) held.add(value);
  else map.set(key, new Set([value]));
}

/** Build the exact catalogue lookups, the canonical group candidates and the version identities. */
function catalogueIndex(report: CatalogueReport): CatalogueIndex {
  const coursesByCode = new Map<string, Set<string>>();
  for (const course of report.courses)
    addTo(coursesByCode, course.code, course.group_id);
  const modulesByCode = new Map<string, Set<string>>();
  const modulesByGroup = new Map<string, readonly CatalogueModuleCandidate[]>();
  const modulesByVersion = new Map<string, string>();
  for (const group of report.modules) {
    const candidates = group.candidates.map((candidate) => ({
      ...candidate,
      group_id: group.group_id,
    }));
    modulesByGroup.set(group.group_id, candidates);
    for (const candidate of candidates) {
      if (candidate.code !== null)
        addTo(modulesByCode, candidate.code, group.group_id);
      modulesByVersion.set(candidate.source_version_id, group.group_id);
    }
  }
  return { coursesByCode, modulesByCode, modulesByGroup, modulesByVersion };
}

/**
 * Resolve one module group's sole policy version and record it for the reads.
 *
 * `recorded` reports whether this call recorded a selection that was absent before, which is the
 * only signal a second batch needs.
 */
function soleVersion(
  index: CatalogueIndex,
  groupId: string,
  selections: Record<string, string>,
): { versionId: string | null; recorded: boolean } {
  const versions = new Set(
    (index.modulesByGroup.get(groupId) ?? [])
      .filter((candidate) => candidate.selected_by_policy)
      .map((candidate) => candidate.source_version_id),
  );
  const [only] = [...versions];
  const versionId = versions.size === 1 && only !== undefined ? only : null;
  const recorded = versionId !== null && selections[groupId] === undefined;
  if (recorded && versionId !== null) selections[groupId] = versionId;
  return { versionId, recorded };
}

/** Return whether one group has several policy versions. */
function severalVersions(index: CatalogueIndex, groupId: string): boolean {
  return (
    new Set(
      (index.modulesByGroup.get(groupId) ?? [])
        .filter((candidate) => candidate.selected_by_policy)
        .map((candidate) => candidate.source_version_id),
    ).size > 1
  );
}

/** Return the transient candidate details of one module group. */
function moduleCandidate(
  index: CatalogueIndex,
  groupId: string,
): ImportIssueCandidate {
  const [first] = index.modulesByGroup.get(groupId) ?? [];
  return {
    groupId,
    code: first?.code ?? null,
    name: first ? moduleName(first) : "",
  };
}

/** Return the transient candidate details of one course group. */
function courseCandidate(
  report: CatalogueReport,
  groupId: string,
): ImportIssueCandidate {
  const found = report.courses.find((item) => item.group_id === groupId);
  return {
    groupId,
    code: found?.code ?? null,
    name: found ? (found.name_fi ?? found.name_en ?? found.code) : "",
  };
}

/** Index every module node of the loaded reports by its canonical group identity. */
function moduleNodes(
  reports: Readonly<Record<string, StudyStructureReport>>,
): Map<string, StructureModule> {
  const nodes = new Map<string, StructureModule>();
  const visit = (module: StructureModule) => {
    nodes.set(module.module.group_id, module);
    const walk = (rule: StructureRule) => {
      if (rule.module) visit(rule.module);
      for (const child of rule.children) walk(child);
    };
    walk(module.rule);
  };
  for (const report of Object.values(reports)) visit(report.root);
  return nodes;
}

/**
 * Return one module's direct official module children.
 *
 * Transparent composite and choice rules are flattened and the walk stops at a nested module,
 * matching the placement owner's scope traversal rather than every same-named descendant.
 */
function directModuleChildren(
  module: StructureModule,
): readonly StructureModule["module"][] {
  const children = new Map<string, StructureModule["module"]>();
  const walk = (rule: StructureRule) => {
    if (rule.module) {
      children.set(rule.module.module.group_id, rule.module.module);
      return;
    }
    for (const child of rule.children) walk(child);
  };
  walk(module.rule);
  return [...children.values()];
}

/** Return whether one catalogue group is an eligible degree programme. */
function isDegreeGroup(index: CatalogueIndex, groupId: string): boolean {
  return (index.modulesByGroup.get(groupId) ?? []).some(
    (candidate) => candidate.module_type === DEGREE_PROGRAMME,
  );
}

/** Return the unique degree group of one code, when it names exactly one. */
function degreeGroup(index: CatalogueIndex, code: string): string | null {
  const groups = [...(index.modulesByCode.get(code) ?? [])].filter((groupId) =>
    isDegreeGroup(index, groupId),
  );
  return groups.length === 1 ? groups[0] : null;
}

/** Return the group one top-level extracted module resolves to, when it names exactly one. */
function topGroup(
  index: CatalogueIndex,
  module: ExtractedModule,
): string | null {
  if (module.sourceVersionId !== null) {
    const group = index.modulesByVersion.get(module.sourceVersionId);
    if (group !== undefined) return group;
  }
  if (module.code === null) return null;
  const degree = degreeGroup(index, module.code);
  if (degree !== null) return degree;
  const groups = [...(index.modulesByCode.get(module.code) ?? [])];
  return groups.length === 1 ? groups[0] : null;
}

/** One top-level extracted module and the programme group it resolves to, when it resolves. */
type TopEntry = {
  module: ExtractedModule;
  groupId: string | null;
  ambiguous: ImportIssueCandidate[];
};

/**
 * Collect the neutral plan's top-level extracted modules with the programme group each one resolves
 * to. An unresolved top-level module keeps its place with null identity, and a code that names
 * several catalogue groups carries those candidates.
 */
function programmeEntries(
  plan: ExtractedPlan,
  index: CatalogueIndex,
): TopEntry[] {
  const entries: TopEntry[] = [];
  for (const module of plan.programmes) {
    const groupId = topGroup(index, module);
    if (groupId !== null) {
      entries.push({ module, groupId, ambiguous: [] });
      continue;
    }
    const groups =
      module.code === null
        ? []
        : [...(index.modulesByCode.get(module.code) ?? [])];
    entries.push({
      module,
      groupId: null,
      ambiguous:
        groups.length > 1
          ? groups.map((group) => moduleCandidate(index, group))
          : [],
    });
  }
  return entries;
}

/** Visit every extracted module of a plan in document order. */
function everyModule(
  items: readonly ExtractedItem[],
  visit: (module: ExtractedModule) => void,
): void {
  for (const item of items) {
    if (item.kind !== "module") continue;
    visit(item);
    everyModule(item.children, visit);
  }
}

/**
 * A module match's scoped group entries and the candidates an ambiguity names.
 *
 * A list holding more than one entry is ambiguous, and a repeated group counts as a separate entry.
 */
type ScopedMatch = {
  groups: string[];
  candidates: ImportIssueCandidate[];
};

/**
 * Match one nested module among the direct module children of its resolved parent scope by exact
 * code and then by exact Finnish-or-English name. A coded nested module with a resolved parent and
 * no scoped match resolves to the catalogue group its exact code names when that code names one
 * group, and an ambiguous code names its candidates.
 */
function scopedModuleMatch(
  module: ExtractedModule,
  parent: StructureModule | undefined,
): ScopedMatch {
  if (!parent) return { groups: [], candidates: [] };
  const children = directModuleChildren(parent);
  const byCode =
    module.code === null
      ? []
      : children.filter((child) => child.code === module.code);
  const matched = byCode.length
    ? byCode
    : children.filter((child) => sameOfficialName(child, module.name));
  const groups: string[] = [];
  const candidates: ImportIssueCandidate[] = [];
  for (const child of matched) {
    if (!groups.includes(child.group_id)) groups.push(child.group_id);
    candidates.push({
      groupId: child.group_id,
      code: child.code,
      name: moduleName(child),
    });
  }
  return { groups, candidates };
}

/** Build one resolved module node. */
function moduleNode(
  module: ExtractedModule,
  groupId: string,
  versionId: string | null,
): ImportedModule {
  return {
    kind: "module",
    groupId,
    versionId,
    code: module.code,
    name: module.name,
    children: [],
  };
}

/** Build one null-identity module placeholder with the extracted code and name. */
function placeholderModule(module: ExtractedModule): ImportedModule {
  return {
    kind: "module",
    groupId: null,
    versionId: null,
    code: module.code,
    name: module.name,
    children: [],
  };
}

/** Build one resolved or null-identity course node and record its issue when not unique. */
function courseNode(
  course: ExtractedCourse,
  context: WalkContext,
): { node: ImportedItem; issue: ImportIssue | null } {
  const groups = [...(context.index.coursesByCode.get(course.code) ?? [])];
  if (groups.length === 1) {
    return {
      node: { ...course, groupId: groups[0] },
      issue: null,
    };
  }
  return {
    node: { ...course, groupId: null },
    issue: {
      name: course.name,
      code: course.code,
      reason:
        groups.length === 0 ? "no_official_match" : "ambiguous_official_match",
      candidates:
        groups.length > 1
          ? groups.map((groupId) => courseCandidate(context.catalogue, groupId))
          : undefined,
    },
  };
}

/**
 * Create the shared selection, module resolution, issue and root bookkeeping one plan or row walk
 * keeps.
 *
 * `resolved` builds one resolved module node, records a sole policy selection the walk meets and
 * records a newly needed root, and `nested` resolves one nested module item against its parent
 * scope. `recordedSelection` reports whether any sole selection was recorded.
 */
function walkTools(context: WalkContext): {
  resolved(
    item: ExtractedModule,
    groupId: string,
    versionId?: string | null,
  ): ImportedModule;
  nested(
    item: ExtractedModule,
    parentGroupId: string | null,
    scoped: ScopedMatch,
  ): ImportedModule;
  issue(
    item: ExtractedItem,
    reason: ImportIssue["reason"],
    candidates?: readonly ImportIssueCandidate[],
  ): void;
  neededRoots: Set<string>;
  issues: ImportIssue[];
  recordedSelection(): boolean;
} {
  const issues: ImportIssue[] = [];
  const neededRoots = new Set<string>();
  let recorded = false;

  const versionFor = (groupId: string): string | null => {
    const recordedVersion = context.selections[groupId];
    if (recordedVersion !== undefined) return recordedVersion;
    const { versionId, recorded: changed } = soleVersion(
      context.index,
      groupId,
      context.selections,
    );
    recorded ||= changed;
    return versionId;
  };

  const issue = (
    item: ExtractedItem,
    reason: ImportIssue["reason"],
    candidates?: readonly ImportIssueCandidate[],
  ) => {
    issues.push({
      name: item.name,
      code: item.code,
      reason,
      ...(candidates?.length ? { candidates } : {}),
    });
  };

  const resolved = (
    item: ExtractedModule,
    groupId: string,
    versionId: string | null = versionFor(groupId),
  ): ImportedModule => {
    const node = moduleNode(item, groupId, versionId);
    if (!context.tree.has(groupId) && versionId !== null)
      neededRoots.add(groupId);
    return node;
  };

  const nested = (
    item: ExtractedModule,
    parentGroupId: string | null,
    scoped: ScopedMatch,
  ): ImportedModule => {
    const versionGroup =
      item.sourceVersionId === null
        ? undefined
        : context.index.modulesByVersion.get(item.sourceVersionId);
    if (versionGroup !== undefined)
      return resolved(item, versionGroup, item.sourceVersionId);
    let groupId: string | null = null;
    let ambiguous: ImportIssueCandidate[] = [];
    if (scoped.groups.length === 1) groupId = scoped.groups[0];
    else if (scoped.groups.length > 1) ambiguous = scoped.candidates;
    const pending =
      parentGroupId !== null &&
      !context.tree.has(parentGroupId) &&
      !context.unavailable.has(parentGroupId) &&
      (severalVersions(context.index, parentGroupId) ||
        context.selectionRequired.has(parentGroupId));
    // A coded nested module with a resolved parent and no scoped match falls back to the
    // catalogue groups its exact code names. Several groups stay ambiguous.
    if (
      groupId === null &&
      ambiguous.length === 0 &&
      !pending &&
      parentGroupId !== null &&
      item.code !== null
    ) {
      const groups = [...(context.index.modulesByCode.get(item.code) ?? [])];
      if (groups.length === 1) groupId = groups[0];
      else if (groups.length > 1)
        ambiguous = groups.map((candidateGroupId) =>
          moduleCandidate(context.index, candidateGroupId),
        );
    }
    if (groupId !== null) return resolved(item, groupId);
    const placeholder = placeholderModule(item);
    issue(
      item,
      pending
        ? "version_choice_pending"
        : ambiguous.length
          ? "ambiguous_official_match"
          : "no_official_match",
      ambiguous,
    );
    return placeholder;
  };

  return {
    resolved,
    nested,
    issue,
    neededRoots,
    issues,
    recordedSelection: () => recorded,
  };
}

/** Walk one neutral plan with the loaded official tree and build the resolved plan and its issues. */
function walkPlan(
  entries: readonly TopEntry[],
  context: WalkContext,
): WalkResult {
  const tools = walkTools(context);
  const result: ImportedPlan = { programmes: [] };

  const walkChildren = (
    node: ImportedModule,
    items: readonly ExtractedItem[],
    parentGroupId: string | null,
  ) => {
    const parent =
      parentGroupId === null ? undefined : context.tree.get(parentGroupId);
    for (const item of items) {
      if (item.kind === "course") {
        const resolved = courseNode(item, context);
        node.children.push(resolved.node);
        if (resolved.issue) tools.issues.push(resolved.issue);
        continue;
      }
      const child = tools.nested(
        item,
        parentGroupId,
        scopedModuleMatch(item, parent),
      );
      node.children.push(child);
      walkChildren(child, item.children, child.groupId);
    }
  };

  for (const entry of entries) {
    const { module, groupId, ambiguous } = entry;
    if (groupId === null) {
      const node = placeholderModule(module);
      result.programmes.push(node);
      tools.issue(
        module,
        ambiguous.length ? "ambiguous_official_match" : "no_official_match",
        ambiguous,
      );
      walkChildren(node, module.children, null);
      continue;
    }
    const node = tools.resolved(module, groupId);
    result.programmes.push(node);
    walkChildren(node, module.children, node.groupId);
  }
  return {
    plan: result,
    issues: tools.issues,
    neededRoots: [...tools.neededRoots],
    recordedSelection: tools.recordedSelection(),
  };
}

/** One captured frame of the Sisu print's document-order module stack. */
type RowFrame = {
  node: ImportedModule;
  x: number;
  groupId: string | null;
  topLevel: boolean;
  anomaly: boolean;
};

/** Return the parent frame of one stack frame, or null for the first frame. */
function rowParentOf(
  stack: readonly RowFrame[],
  frame: RowFrame,
): RowFrame | null {
  const index = stack.indexOf(frame);
  return index > 0 ? stack[index - 1] : null;
}

/** Return every geometric parent frame one positioned module row may belong to. */
function rowGeometricCandidates(
  stack: readonly RowFrame[],
  x: number,
): { candidates: RowFrame[]; defaultParent: RowFrame } {
  const base =
    [...stack].reverse().find((frame) => !frame.topLevel && !frame.anomaly) ??
    stack[stack.length - 1];
  const same = stack.filter(
    (frame) =>
      !frame.topLevel &&
      !frame.anomaly &&
      Math.abs(frame.x - x) <= INDENT_TOLERANCE,
  );
  if (same.length) {
    const sibling = rowParentOf(stack, same[0]);
    if (!sibling) throw new Error(INVALID_SISU_PDF_PLAN);
    return {
      candidates: [same[same.length - 1], sibling],
      defaultParent: sibling,
    };
  }
  if (base && x > base.x + INDENT_TOLERANCE)
    return { candidates: [base], defaultParent: base };
  const top = stack[stack.length - 1];
  const candidates = [top];
  for (const frame of [...stack].reverse()) {
    if (Math.abs(frame.x - x) > INDENT_TOLERANCE) continue;
    const parent = rowParentOf(stack, frame);
    if (parent) candidates.push(parent);
  }
  return { candidates, defaultParent: top };
}

/**
 * Match one positioned module row among the direct official module children of its candidate
 * frames' loaded reports by exact code and then exact Finnish-or-English official name.
 */
function rowScopedMatch(
  row: SisuPdfRow,
  frames: readonly RowFrame[],
  context: WalkContext,
): {
  pairs: { frame: RowFrame; groupId: string }[];
  candidates: ImportIssueCandidate[];
} {
  const pairs: { frame: RowFrame; groupId: string }[] = [];
  const candidates = new Map<string, ImportIssueCandidate>();
  for (const frame of frames) {
    if (frame.groupId === null) continue;
    const parent = context.tree.get(frame.groupId);
    if (!parent) continue;
    const children = directModuleChildren(parent);
    const byCode =
      row.code === null
        ? []
        : children.filter((child) => child.code === row.code);
    const matched = byCode.length
      ? byCode
      : children.filter((child) => sameOfficialName(child, row.name));
    for (const child of matched) {
      if (
        !pairs.some(
          (pair) => pair.frame === frame && pair.groupId === child.group_id,
        )
      )
        pairs.push({ frame, groupId: child.group_id });
      if (!candidates.has(child.group_id))
        candidates.set(child.group_id, {
          groupId: child.group_id,
          code: child.code,
          name: moduleName(child),
        });
    }
  }
  return { pairs, candidates: [...candidates.values()] };
}

/**
 * Walk one Sisu print's positioned rows with the loaded official tree and build the resolved plan,
 * its issues and the roots and selection the walk needs.
 *
 * A left-margin module row or a coded row with no open frame whose exact code names one degree
 * programme starts a top-level programme. Any other coded row with no open frame starts a
 * top-level entry that resolves to its degree programme or one catalogue group and otherwise stays
 * a named placeholder. A code-less row with no open frame is skipped, and every other module row
 * joins the open frames by its printed column and official direct children. A course joins the
 * current frame. A course row with no code or no open frame, a print with no module rows, or rows
 * that yield no top-level entry fail with `Invalid Sisu PDF plan`.
 */
function walkRows(
  rows: readonly SisuPdfRow[],
  context: WalkContext,
): WalkResult {
  const tools = walkTools(context);
  const result: ImportedPlan = { programmes: [] };
  const moduleRows = rows.filter((row) => row.kind === "module");
  if (!moduleRows.length) throw new Error(INVALID_SISU_PDF_PLAN);
  const leftMargin = Math.min(...moduleRows.map((row) => row.x));
  let stack: RowFrame[] = [];

  const pushTopLevel = (
    row: SisuPdfRow,
    node: ImportedModule,
    groupId: string | null,
  ) => {
    result.programmes.push(node);
    stack = [];
    stack.push({ node, x: row.x, groupId, topLevel: true, anomaly: false });
  };

  const attach = (
    row: SisuPdfRow,
    node: ImportedModule,
    frame: RowFrame,
    parent: RowFrame,
  ) => {
    parent.node.children.push(node);
    while (stack.length && stack[stack.length - 1] !== parent) stack.pop();
    if (stack[stack.length - 1] !== parent)
      throw new Error(INVALID_SISU_PDF_PLAN);
    frame.anomaly =
      row.x < parent.x - INDENT_TOLERANCE ||
      (Math.abs(row.x - parent.x) <= INDENT_TOLERANCE && parent.anomaly);
    stack.push(frame);
  };

  for (const row of rows) {
    if (row.kind === "course") {
      const current = stack[stack.length - 1];
      if (!current || row.code === null) throw new Error(INVALID_SISU_PDF_PLAN);
      const resolved = courseNode(
        {
          kind: "course",
          code: row.code,
          name: row.name,
          completed: row.completed,
        },
        context,
      );
      current.node.children.push(resolved.node);
      if (resolved.issue) tools.issues.push(resolved.issue);
      continue;
    }
    const item: ExtractedModule = {
      kind: "module",
      code: row.code,
      name: row.name,
      sourceVersionId: null,
      children: [],
    };
    const atLeftMargin = Math.abs(row.x - leftMargin) <= INDENT_TOLERANCE;
    const degree =
      row.code === null ? null : degreeGroup(context.index, row.code);
    if (degree !== null && (atLeftMargin || stack.length === 0)) {
      pushTopLevel(row, tools.resolved(item, degree), degree);
      continue;
    }
    if (stack.length === 0) {
      if (row.code === null) continue;
      const groups = [...(context.index.modulesByCode.get(row.code) ?? [])];
      if (groups.length === 1) {
        const groupId = groups[0];
        pushTopLevel(row, tools.resolved(item, groupId), groupId);
        continue;
      }
      const node = placeholderModule(item);
      pushTopLevel(row, node, null);
      tools.issue(
        item,
        groups.length > 1 ? "ambiguous_official_match" : "no_official_match",
        groups.length > 1
          ? groups.map((candidateGroupId) =>
              moduleCandidate(context.index, candidateGroupId),
            )
          : undefined,
      );
      continue;
    }
    const geometric = rowGeometricCandidates(stack, row.x);
    const defaultParent = geometric.defaultParent;
    const scoped = rowScopedMatch(row, geometric.candidates, context);
    const node = tools.nested(item, defaultParent.groupId, {
      groups: scoped.pairs.map((pair) => pair.groupId),
      candidates: scoped.candidates,
    });
    const matchedFrame =
      scoped.pairs.length === 1 ? scoped.pairs[0].frame : null;
    attach(
      row,
      node,
      {
        node,
        x: row.x,
        groupId: node.groupId,
        topLevel: false,
        anomaly: false,
      },
      matchedFrame ?? defaultParent,
    );
  }
  if (!result.programmes.length) throw new Error(INVALID_SISU_PDF_PLAN);
  return {
    plan: result,
    issues: tools.issues,
    neededRoots: [...tools.neededRoots],
    recordedSelection: tools.recordedSelection(),
  };
}

/** Read one batch of canonical roots and accept its dataset identity. */
async function readBatch(
  cache: ReadCache,
  roots: readonly string[],
  selections: Readonly<Record<string, string>>,
  operationIdentity: string,
  signal: AbortSignal,
): Promise<{
  reports: Readonly<Record<string, StudyStructureReport>>;
  unavailable: ReadonlySet<string>;
  selectionRequired: ReadonlySet<string>;
}> {
  if (!roots.length)
    return {
      reports: {},
      unavailable: new Set(),
      selectionRequired: new Set(),
    };
  const response = await readCachedStudyStructures(
    cache,
    roots,
    selections,
    true,
    signal,
  );
  acceptOperationIdentity(cache, operationIdentity, response.dataset_identity);
  if (signal.aborted) throw cancellationError(signal);
  return {
    reports: response.reports,
    unavailable: new Set(response.unavailable_root_group_ids),
    selectionRequired: new Set(response.version_selection_required),
  };
}

/**
 * Read the first structure batch, walk once, and read one second batch when the walk needs roots
 * or recorded a sole selection.
 */
async function resolveWalk(
  cache: ReadCache,
  catalogue: CatalogueReport,
  index: CatalogueIndex,
  operationIdentity: string,
  signal: AbortSignal,
  firstRoots: ReadonlySet<string>,
  selections: Record<string, string>,
  walk: (context: WalkContext) => WalkResult,
): Promise<WalkResult> {
  const first = await readBatch(
    cache,
    [...firstRoots],
    selections,
    operationIdentity,
    signal,
  );
  let reports = first.reports;
  const unavailable = new Set(first.unavailable);
  const selectionRequired = new Set(first.selectionRequired);
  const context: WalkContext = {
    index,
    catalogue,
    tree: moduleNodes(reports),
    selections,
    unavailable,
    selectionRequired,
  };
  let result = walk(context);
  if (result.neededRoots.length || result.recordedSelection) {
    const second = await readBatch(
      cache,
      [...new Set([...firstRoots, ...result.neededRoots])],
      selections,
      operationIdentity,
      signal,
    );
    reports = { ...reports, ...second.reports };
    for (const id of second.unavailable) unavailable.add(id);
    for (const id of second.selectionRequired) selectionRequired.add(id);
    result = walk({
      ...context,
      tree: moduleNodes(reports),
      unavailable,
      selectionRequired,
    });
  }
  return result;
}

/**
 * Resolve one extracted plan or one Sisu print's positioned rows against the served catalogue and
 * official structures.
 *
 * One catalogue read fixes the operation identity. The programme roots, every version-resolved
 * module group and the sole group of a top-level code are read first, then one additional batch
 * covers newly resolved roots and a sole selection the walk recorded. The positioned rows read the
 * same two batches over the degree-programme groups their module rows name and every group a row's
 * exact code names. Every batch read is checked against the operation identity, and a mismatch
 * fails with the ordinary dataset-changed error. A neutral plan with no resolved programme fails
 * with `Invalid plan file`, and a print that has no module rows, a course row with no code or no
 * open frame, or rows that yield no top-level entry fails with `Invalid Sisu PDF plan`.
 */
export async function resolveExtractedPlan(
  input: ExtractedPlan | ExtractedPdfRows,
  cache: ReadCache,
  signal: AbortSignal,
): Promise<{ plan: ImportedPlan; issues: readonly ImportIssue[] }> {
  const catalogue = await readCachedCatalogue(cache);
  const operationIdentity = catalogue.dataset_identity;
  if (signal.aborted) throw cancellationError(signal);
  const index = catalogueIndex(catalogue);
  const selections: Record<string, string> = {};

  if ("rows" in input) {
    const firstRoots = new Set<string>();
    for (const row of input.rows) {
      if (row.kind !== "module" || row.code === null) continue;
      const groups = [...(index.modulesByCode.get(row.code) ?? [])];
      for (const groupId of groups) soleVersion(index, groupId, selections);
      if (groups.length === 1) firstRoots.add(groups[0]);
      const degree = degreeGroup(index, row.code);
      if (degree !== null) firstRoots.add(degree);
    }
    const result = await resolveWalk(
      cache,
      catalogue,
      index,
      operationIdentity,
      signal,
      firstRoots,
      selections,
      (context) => walkRows(input.rows, context),
    );
    return { plan: result.plan, issues: result.issues };
  }

  const entries = programmeEntries(input, index);
  if (!entries.some((entry) => entry.groupId !== null))
    throw new Error(INVALID_PLAN_FILE);
  const firstRoots = new Set<string>();
  for (const entry of entries)
    if (entry.groupId !== null) firstRoots.add(entry.groupId);
  // Only a top-level module's code is matched before the first read, so only a top-level code
  // records a sole policy version or joins the first batch. A nested coded module's fallback
  // resolves during the walk and its newly needed root joins the second batch.
  everyModule(input.programmes, (module) => {
    if (module.sourceVersionId === null) return;
    const groupId = index.modulesByVersion.get(module.sourceVersionId);
    if (groupId === undefined) return;
    if (selections[groupId] === undefined)
      selections[groupId] = module.sourceVersionId;
    firstRoots.add(groupId);
  });
  for (const entry of entries) {
    if (entry.module.code === null) continue;
    const groups =
      index.modulesByCode.get(entry.module.code) ?? new Set<string>();
    let onlyGroup: string | null = null;
    for (const groupId of groups) {
      soleVersion(index, groupId, selections);
      onlyGroup = groupId;
    }
    if (groups.size === 1 && onlyGroup !== null) firstRoots.add(onlyGroup);
  }
  const result = await resolveWalk(
    cache,
    catalogue,
    index,
    operationIdentity,
    signal,
    firstRoots,
    selections,
    (context) => walkPlan(entries, context),
  );
  return { plan: result.plan, issues: result.issues };
}
