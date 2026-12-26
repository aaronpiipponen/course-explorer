/** Compare composition: persisted unique slots, transient requests and an accessible floating picker. */
import { useEffect, useRef, useState } from "react";
import type { CatalogueCourse } from "../../api/types";
import { useProfileSelector } from "../../state/useProfileSelector";
import { useAction } from "../../shared/useAction";
import { ErrorNotice } from "../../shared/ErrorNotice";
import { useWording } from "../../shared/useWording";
import { useCourseSummaries } from "../../shared/course/useCourseSummaries";
import { removeComparisonSlot, replaceComparisonSlot } from "./actions";
import { CompareSlot } from "./CompareSlot";
import { ComparePicker } from "./ComparePicker";
import { ComparisonResults } from "./ComparisonResults";
import { useComparison } from "./useComparison";
import { usePhoneTabsOnClose } from "../../shared/usePhoneTabsOnClose";
import { HelpLink, HelpTip, type HelpSection } from "../../shared/HelpTip";

/** Render the comparison slots, picker and backend comparison result. */
export function ComparePane() {
  const { store, value: slots } = useProfileSelector(
    (state) => state.compare.slots,
  );
  const summaryA = useCourseSummaries(slots[0] ? [slots[0]] : []);
  const summaryB = useCourseSummaries(slots[1] ? [slots[1]] : []);
  const slotSummaries = [summaryA, summaryB] as const;
  const hydrationError = summaryA.error ?? summaryB.error;
  const { report, loading, error } = useComparison(slots);
  const { runAction, error: actionError } = useAction();
  const { language, t, tn } = useWording();
  const [target, setTarget] = useState<0 | 1 | null>(null);
  usePhoneTabsOnClose(target !== null);
  const wrapperRefs = useRef<(HTMLDivElement | null)[]>([]);
  const opener = useRef<HTMLElement | null>(null);
  const pendingFocus = useRef<0 | 1 | null>(null);
  const openPicker = (slot: 0 | 1, element: HTMLElement) => {
    opener.current = element;
    setTarget(slot);
  };
  const closePicker = (restoreFocus = true) => {
    setTarget(null);
    if (restoreFocus) requestAnimationFrame(() => opener.current?.focus());
  };
  const pick = (course: CatalogueCourse) => {
    const current = target;
    if (current === null) return;
    runAction(() => replaceComparisonSlot(store, course.group_id, current));
    pendingFocus.current = current;
    closePicker(false);
  };
  useEffect(() => {
    if (pendingFocus.current === null) return;
    const slot = pendingFocus.current;
    const trigger =
      wrapperRefs.current[slot]?.querySelector<HTMLElement>(".course-card");
    if (trigger) {
      trigger.focus();
      pendingFocus.current = null;
    }
  }, [slotSummaries[0].courses, slotSummaries[1].courses, slots]);
  useEffect(() => {
    if (target === null) return;
    const outside = (event: PointerEvent) => {
      if (
        event.target instanceof Element &&
        event.target.closest(".language-control")
      )
        return;
      const picker = document.querySelector(".compare-picker-panel");
      const slotsElement = document.querySelector(".compare-slots");
      if (
        event.target instanceof Node &&
        !picker?.contains(event.target) &&
        !slotsElement?.contains(event.target)
      )
        closePicker(false);
    };
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        closePicker(true);
      }
      if (event.key === "ArrowLeft" || event.key === "ArrowRight")
        event.stopImmediatePropagation();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", keydown, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", keydown, true);
    };
  }, [target]);
  const help: readonly HelpSection[] = [
    {
      heading: (
        <HelpLink href="/docs/guide-compare#the-two-slots">
          {t("Compare")}
        </HelpLink>
      ),
      body: t(
        "Choose a course for A and B by name or code. You can also use Add to comparison in a course menu. Replace changes one slot and Remove empties it. The picker has its own Active only setting.",
      ),
    },
    {
      heading: (
        <HelpLink href="/docs/comparison#the-five-meters">
          {t("Percentages")}
        </HelpLink>
      ),
      body: (
        <>
          <p>
            {tn(
              "The {link} compares the courses as a whole using their names, content and learning outcomes.",
              {
                link: (
                  <HelpLink href="/docs/comparison#the-five-meters">
                    {t("overall relatedness")}
                  </HelpLink>
                ),
              },
            )}
          </p>
          <p>
            {t(
              "The content similarity compares content text with content text.",
            )}
          </p>
          <p>
            {t(
              "The learning-outcome similarity compares learning outcomes with learning outcomes.",
            )}
          </p>
          <p>
            {tn(
              "The {link} estimates how much of one course's content and learning outcomes has a match in the other. The two directions can differ. A high A-to-B value does not imply the same B-to-A value.",
              {
                link: (
                  <HelpLink href="/docs/comparison#overlap-calibration-and-the-verdict">
                    {t("overlap")}
                  </HelpLink>
                ),
              },
            )}
          </p>
        </>
      ),
    },
    {
      heading: (
        <HelpLink href="/docs/guide-compare#the-verdict">
          {t("Analysis")}
        </HelpLink>
      ),
      body: (
        <>
          <p>
            {tn(
              "The stronger overlap decides the {link} first. Otherwise overall relatedness decides the label. These are estimates from teaching text, not official equivalence or a credit-transfer decision.",
              {
                link: (
                  <HelpLink href="/docs/guide-compare#the-verdict">
                    {t("overlap labels")}
                  </HelpLink>
                ),
              },
            )}
          </p>
          <p>
            {tn(
              "A meter reads {link} when one course has no text for it or the courses share no language. 0% is a real result. Includes derived text means that some of the compared text is a translation.",
              {
                link: (
                  <HelpLink href="/docs/comparison#not-available">
                    {t("not available")}
                  </HelpLink>
                ),
              },
            )}
          </p>
        </>
      ),
    },
  ];
  const helpButton = (
    <HelpTip
      title={t("Compare")}
      explain="Explain comparison"
      sections={help}
    />
  );
  return (
    <main
      className="pane-content compare-pane"
      role="tabpanel"
      aria-label={t("Compare")}
    >
      <div
        className="compare-main"
        data-picker-open={target !== null || undefined}
      >
        <div className="compare-slots" inert={target !== null}>
          {([0, 1] as const).map((slot) => {
            const id = slots[slot];
            const summary = slotSummaries[slot];
            const course = id
              ? (summary.courses.find((item) => item.group_id === id) ?? null)
              : null;
            return (
              <div
                key={slot}
                data-slot={slot}
                ref={(element) => {
                  wrapperRefs.current[slot] = element;
                }}
              >
                <CompareSlot
                  slot={slot}
                  occupied={id !== null}
                  course={course}
                  loading={id !== null && summary.loading && course === null}
                  targeted={target === slot}
                  onChoose={(element) => openPicker(slot, element)}
                  onRemove={() => {
                    runAction(() => removeComparisonSlot(store, slot));
                    setTarget(null);
                  }}
                />
              </div>
            );
          })}
        </div>
        <div className="compare-picker-anchor">
          <ComparePicker
            target={target}
            onClose={() => closePicker(true)}
            onPick={pick}
          />
        </div>
        {(hydrationError || error || actionError) && (
          <ErrorNotice
            error={hydrationError ?? error ?? actionError!}
            language={language}
          />
        )}
        <ComparisonResults
          report={report}
          loading={loading}
          failed={error !== null}
          help={helpButton}
        />
      </div>
    </main>
  );
}
