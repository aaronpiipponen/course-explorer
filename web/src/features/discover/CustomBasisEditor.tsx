/** The custom discovery basis editor: one shared narrowing picker over a removable course list. */
import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { CourseSummary } from "../../api/types";
import { PaneSlideContext } from "../../app/paneSlide";
import { ErrorNotice } from "../../shared/ErrorNotice";
import { CourseListRow } from "../../shared/course/CourseListRow";
import { CourseLookupBox } from "../../shared/course/CourseLookupBox";
import { courseName } from "../../shared/course/presentation";
import { TRASH } from "../../shared/icons";
import { PHONE_RISE_EASE } from "../../shared/phoneMotion";
import { useReducedMotion } from "../../shared/useReducedMotion";
import { useScrollableList } from "../../shared/useScrollableList";
import { useWording } from "../../shared/useWording";

/** Render the picker that adds courses and the resolved list that removes them. */
export function CustomBasisEditor({
  open,
  courseIds,
  courses,
  loading,
  error,
  onAdd,
  onRemove,
}: {
  open: boolean;
  courseIds: readonly string[];
  courses: readonly CourseSummary[];
  loading: boolean;
  error: Error | null;
  onAdd: (groupId: string) => void;
  onRemove: (groupId: string) => void;
}) {
  const { language, t } = useWording();
  const [query, setQuery] = useState("");
  const [activeOnly, setActiveOnly] = useState(true);
  const searchHost = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  const paneSliding = useContext(PaneSlideContext);
  const still = reducedMotion || paneSliding;
  const [closing, setClosing] = useState(false);
  const shown = useRef<ReadonlySet<string>>(new Set());
  const searchActive = open && query.trim().length > 0;
  const panelActive = searchActive || closing;
  const clearClosing = useCallback(() => setClosing(false), []);
  const startClosing = useCallback(() => {
    if (reducedMotion) return;
    setClosing(true);
  }, [reducedMotion]);
  useScrollableList(list, [courses.length, loading, panelActive]);
  // A closed basis overlay starts the next opening with its list, not a stale search.
  useEffect(() => {
    if (!open) {
      clearClosing();
      setQuery("");
    }
  }, [open, clearClosing]);
  // A reduced-motion preference suppresses the transition, so the closing state ends at once.
  useLayoutEffect(() => {
    if (reducedMotion && closing) clearClosing();
  }, [reducedMotion, closing, clearClosing]);
  // A pointer press outside the search closes its panel and restores the list behind it. A press
  // inside an open dialog or on its scrim belongs to that dialog.
  useEffect(() => {
    if (!searchActive) return;
    const outside = (event: PointerEvent) => {
      if (
        event.target instanceof Element &&
        !event.target.closest('[role="dialog"], .dialog-scrim') &&
        !searchHost.current?.contains(event.target)
      ) {
        startClosing();
        setQuery("");
      }
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [searchActive, startClosing]);
  // A course added while the search hides the list waits collapsed until the list returns.
  useEffect(() => {
    if (panelActive) {
      const current = new Set(courses.map((course) => course.group_id));
      shown.current = new Set(
        [...shown.current].filter((id) => current.has(id)),
      );
      return;
    }
    shown.current = new Set(courses.map((course) => course.group_id));
  }, [courses, panelActive]);
  const changeQuery = (next: string) => {
    if (open && query.trim().length > 0 && next.trim().length === 0)
      startClosing();
    else if (next.trim().length > 0) clearClosing();
    setQuery(next);
  };
  // An Escape with search text clears the search before the overlay handler sees the key.
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!searchActive || event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    changeQuery("");
  };
  return (
    <div
      className={`custom-basis-editor${error ? " has-error" : ""}`}
      onKeyDown={onKeyDown}
    >
      <div
        className={`custom-basis-search${panelActive ? " active" : ""}`}
        ref={searchHost}
        onTransitionEnd={(event) => {
          // Hold the layout until the panel's own visibility transition ends.
          if (
            closing &&
            event.target instanceof HTMLElement &&
            event.target.classList.contains("course-lookup-popover") &&
            event.propertyName === "visibility"
          )
            clearClosing();
        }}
      >
        <CourseLookupBox
          open={open}
          query={query}
          onQuery={changeQuery}
          activeOnly={activeOnly}
          onActiveOnly={setActiveOnly}
          frame={(results) => (
            <>
              {error && <ErrorNotice error={error} language={language} />}
              {!error && loading && !panelActive && courses.length === 0 && (
                <p className="discover-basis-status">
                  {t("Loading course details…")}
                </p>
              )}
              {!error && (
                <div className="custom-basis-list thin-scrollbar" ref={list}>
                  <div
                    className="custom-basis-rows"
                    aria-hidden={panelActive || undefined}
                    inert={panelActive}
                  >
                    <AnimatePresence initial={false}>
                      {courses.map((course) => {
                        const known = shown.current.has(course.group_id);
                        const waiting = panelActive && !known && !still;
                        return (
                          <motion.div
                            key={course.group_id}
                            className="custom-basis-row-motion"
                            layout={still || panelActive ? false : "position"}
                            initial={
                              still || known ? false : { opacity: 0, height: 0 }
                            }
                            animate={
                              waiting
                                ? { opacity: 0, height: 0 }
                                : { opacity: 1, height: "auto" }
                            }
                            exit={{ opacity: 0, height: 0 }}
                            transition={
                              still || panelActive
                                ? { duration: 0 }
                                : { duration: 0.45, ease: PHONE_RISE_EASE }
                            }
                          >
                            <div className="custom-basis-row">
                              <CourseListRow course={course} reveal />
                              <button
                                type="button"
                                className="custom-basis-remove icon-btn danger"
                                aria-label={t(
                                  "Remove {code} {name} from the basis",
                                  {
                                    code: course.code,
                                    name: courseName(course, language),
                                  },
                                )}
                                onClick={() => onRemove(course.group_id)}
                              >
                                {TRASH}
                              </button>
                            </div>
                          </motion.div>
                        );
                      })}
                    </AnimatePresence>
                  </div>
                  {results}
                </div>
              )}
              {error && results}
            </>
          )}
          pick={(course) =>
            courseIds.includes(course.group_id)
              ? {
                  onPick: () => onRemove(course.group_id),
                  text: t("- remove"),
                  ariaLabel: t("Remove {code} {name} from the basis", {
                    code: course.code,
                    name: courseName(course, language),
                  }),
                  current: true,
                }
              : {
                  onPick: () => onAdd(course.group_id),
                  text: t("+ add"),
                  ariaLabel: t("Add {code} {name} to the basis", {
                    code: course.code,
                    name: courseName(course, language),
                  }),
                }
          }
        />
      </div>
    </div>
  );
}
