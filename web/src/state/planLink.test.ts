/** Proof that the compact plan format rebuilds one large profile exactly and refuses bad links. */
import { describe, expect, it } from "vitest";
import type { CatalogueReport } from "../api/types";
import type { Profile, ProfileState } from "./types";
import { decodePlanLink, encodePlanLink, planKey } from "./planLink";
import { planKeysFor } from "../test/planKeys";
import { validateProfile } from "./validation";

const COURSE_COUNT = 1500;
const MODULE_COUNT = 300;
const HEX = "0123456789abcdef";

function courseId(index: number): string {
  const suffix = Array.from(
    { length: 40 },
    (_, position) => HEX[(index * 7 + position * 5) % HEX.length],
  ).join("");
  return `otm-${String(index).padStart(4, "0")}-${suffix}`;
}

function moduleId(index: number): string {
  return `otm-module-${String(index).padStart(3, "0")}-${HEX.repeat(2)}`;
}

function versionId(index: number, candidate: number): string {
  return `otm-version-${String(index).padStart(3, "0")}-${candidate}-${HEX}`;
}

function buildCatalogue(): CatalogueReport {
  const courses = Array.from({ length: COURSE_COUNT }, (_, index) => ({
    group_id: courseId(index),
    code: `C${index}`,
    name_fi: null,
    name_en: `Course ${index}`,
    credits_min: "5",
    credits_max: "5",
    is_active: true,
  }));
  const modules = Array.from({ length: MODULE_COUNT }, (_, index) => ({
    group_id: moduleId(index),
    candidates: Array.from(
      { length: index % 2 === 0 ? 1 : 2 },
      (_, candidate) => ({
        source_version_id:
          index === 0 ? moduleId(index) : versionId(index, candidate),
        module_type: index < 3 ? "DegreeProgramme" : "StudyModule",
        code: `M${index}`,
        name_fi: null,
        name_en: `Module ${index}`,
        validity_start: "2026-08-01",
        validity_end: "2027-07-31",
        curriculum_periods: [],
      }),
    ),
  }));
  return {
    dataset_identity: "plan-link-test",
    courses,
    modules,
    filter_options: {
      academic_year_start: 2026,
      course_academic_years: [2026],
      module_academic_years: [2026],
      course_credits_min: "0",
      course_credits_max: "60",
      module_credits_min: "0",
      module_credits_max: "120",
      credit_filter_step: "5",
      module_types: ["DegreeProgramme", "StudyModule", "GroupingModule"],
    },
  } as unknown as CatalogueReport;
}

/** Build a profile that uses every encoded position, a full course set and nested structures. */
function buildProfile(catalogue: CatalogueReport): Profile {
  const courses = catalogue.courses.map((course) => course.group_id);
  const modules = catalogue.modules.map((module) => module.group_id);
  const selected = courses.slice(0, 200);
  const completed = selected.slice(0, 60);
  const programmes = modules.slice(0, 3);
  const programmeKey = `p:${encodeURIComponent(programmes[0])}`;
  const version = (index: number) =>
    catalogue.modules[index].candidates[0].source_version_id;
  const state: ProfileState = {
    language: "fi",
    selectedCourseIds: selected,
    completedCourseIds: completed,
    search: {
      query: "ohjelmointi",
      activeOnly: false,
      side: "modules",
      filters: {
        hideCompleted: true,
        hideSelected: false,
        courseCreditsMin: 5,
        courseCreditsMax: 30,
        courseAcademicYear: 2026,
        prerequisitesCovered: "partly",
        prerequisitesBasis: "selected",
        moduleType: "StudyModule",
        moduleCreditsMin: 10,
        moduleCreditsMax: null,
        moduleAcademicYear: 2026,
      },
    },
    compare: {
      slots: [selected[0], selected[100]],
      pickerQuery: "vertailu",
      pickerActiveOnly: false,
    },
    prerequisites: {
      rootCourseId: selected[1],
      courseQuery: "kurssi",
      includeRecommended: true,
      includeInferred: true,
      activeOnly: false,
      basis: "selected",
      excludedCourseIds: [selected[2]],
      completedNodeKeys: [
        `s:${modules[10]}:d:${"a".repeat(24)}`,
        `${programmeKey}/3/m:${modules[20]}/1`,
      ],
      excludedNodeKeys: [`s:${modules[11]}:d:${"b".repeat(24)}`],
    },
    discover: {
      list: "recommended_modules",
      mode: "at_least_one",
      activeOnly: false,
      basis: "custom",
      selectedFilter: "any",
      customCourseIds: selected.slice(60, 90),
      customEdited: false,
      moduleType: "StudyModule",
      basisExpanded: true,
    },
    structure: {
      programmeGroupIds: programmes,
      choices: {
        [`${programmeKey}/3`]: [selected[3], selected[4]],
        [`${programmeKey}/3/m:${modules[20]}/1`]: [selected[5]],
      },
      coursePlacements: {
        [selected[0]]: `${programmeKey}/3`,
        [selected[1]]: null,
      },
      modulePlacements: {
        [modules[20]]: `${programmeKey}/3`,
        [modules[21]]: null,
      },
      moduleVersions: {
        [modules[0]]: version(0),
        [modules[1]]: "otm-version-left-this-catalogue",
        [modules[20]]: version(20),
      },
      courseHolders: {
        [selected[0]]: {
          group_id: programmes[0],
          name_fi: null,
          name_en: "Holder",
        },
      },
      courseOrder: selected.slice(10, 20),
    },
    pendingPlanImport: {
      programmes: [
        {
          kind: "module",
          groupId: programmes[0],
          versionId: version(0),
          code: "M0",
          name: "Programme zero",
          children: [
            {
              kind: "course",
              groupId: selected[0],
              code: "C0",
              name: "Course 0",
              completed: true,
            },
            {
              kind: "module",
              groupId: modules[20],
              versionId: "otm-version-left-this-catalogue",
              code: "M20",
              name: "Nested module",
              children: [
                {
                  kind: "course",
                  groupId: null,
                  code: "CX",
                  name: "Unknown course",
                  completed: false,
                },
              ],
            },
          ],
        },
      ],
    },
  };
  return { name: "Link plan", state };
}

/** Return the same payload with one other format version byte. */
function withVersion(payload: string, version: number): string {
  const standard = payload.replace(/-/gu, "+").replace(/_/gu, "/");
  const binary = atob(standard + "=".repeat((4 - (standard.length % 4)) % 4));
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  bytes[0] = version;
  let output = "";
  for (const byte of bytes) output += String.fromCharCode(byte);
  return btoa(output)
    .replace(/\+/gu, "-")
    .replace(/\//gu, "_")
    .replace(/=+$/u, "");
}

describe("plan link format", () => {
  it("carries a large profile through a link and rebuilds it identically", async () => {
    const catalogue = buildCatalogue();
    const profile = buildProfile(catalogue);
    const payload = await encodePlanLink(profile, planKeysFor(catalogue));
    expect(payload).toMatch(/^[A-Za-z0-9_-]+$/u);

    const decoded = await decodePlanLink(payload, catalogue);
    const source = structuredClone(profile.state);
    delete (source.structure as { courseHolders?: unknown }).courseHolders;
    expect(decoded).toEqual(
      validateProfile({ name: profile.name, state: source }),
    );
  });

  it("refuses an unknown version, a changed catalogue and a damaged link", async () => {
    const catalogue = buildCatalogue();
    const payload = await encodePlanLink(
      buildProfile(catalogue),
      planKeysFor(catalogue),
    );

    await expect(
      decodePlanLink(withVersion(payload, 1), catalogue),
    ).rejects.toThrow();

    const changed = {
      ...catalogue,
      courses: catalogue.courses.filter((_, index) => index !== 0),
    } as unknown as CatalogueReport;
    await expect(decodePlanLink(payload, changed)).rejects.toThrow();

    await expect(
      decodePlanLink(payload.slice(0, payload.length - 8), catalogue),
    ).rejects.toThrow();
    await expect(
      decodePlanLink("not a plan link!", catalogue),
    ).rejects.toThrow();
  });

  it("hashes ids to the same keys as the server build", () => {
    const hex = (value: string) =>
      Array.from(planKey(value))
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join("");
    expect(hex("")).toBe("cbf29ce484");
    expect(hex("a")).toBe("af63dc4c86");
    expect(hex("abc")).toBe("e71fa21905");
    expect(hex("otm-course-0001")).toBe("e1a0d4c194");
  });
});
