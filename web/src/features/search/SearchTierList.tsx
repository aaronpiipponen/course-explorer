/** One virtualized contiguous search tier with logical focus and interaction pinning. */
import {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { defaultRangeExtractor, useVirtualizer } from "@tanstack/react-virtual";
import type { KeyboardEvent, ReactElement, Ref } from "react";
import type { SearchMethod } from "../../api/types";

/** One row's stable key and the markup its caller renders with the row's state. */
export type SearchTierRow = {
  key: string;
  render: (state: {
    isFirst: boolean;
    isLast: boolean;
    onInteractionChange: (active: boolean) => void;
  }) => ReactElement;
};
/** The imperative handle of one search tier: its focus operation and its row count. */
export type SearchTierListHandle = {
  focusRow: (index: number, lastControl: boolean) => void;
  count: number;
};
/** One tier's method, rows, scroll element and boundary handler. */
type SearchTierListProps = {
  method: SearchMethod;
  rows: readonly SearchTierRow[];
  scrollElement: HTMLElement | null;
  onBoundaryFocus: (direction: -1 | 1) => boolean;
  /** The shared height estimate measured by the first tier, before this tier renders. */
  rowEstimate?: number;
  /** Called once when this tier measures its first rendered row. */
  onRowHeight?: (height: number) => void;
  ref?: Ref<SearchTierListHandle>;
};

function SearchTierListView({
  method,
  rows,
  scrollElement,
  onBoundaryFocus,
  rowEstimate,
  onRowHeight,
  ref,
}: SearchTierListProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const [listOffset, setListOffset] = useState(0);
  const [measuredRowHeight, setMeasuredRowHeight] = useState<number | null>(
    null,
  );
  const rowHeight = measuredRowHeight ?? rowEstimate ?? 38;
  const measuredRow = useRef(false);
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
  const [interactionIndex, setInteractionIndex] = useState<number | null>(null);
  const pendingFocus = useRef<{ index: number; lastControl: boolean } | null>(
    null,
  );
  const pinned = useMemo(
    () =>
      [focusedIndex, interactionIndex].filter(
        (value): value is number => value !== null && value < rows.length,
      ),
    [focusedIndex, interactionIndex, rows.length],
  );
  const rangeExtractor = useCallback(
    (range: Parameters<typeof defaultRangeExtractor>[0]) =>
      [...new Set([...defaultRangeExtractor(range), ...pinned])].sort(
        (left, right) => left - right,
      ),
    [pinned],
  );
  const virtualizer = useVirtualizer<HTMLElement, HTMLDivElement>({
    count: rows.length,
    getScrollElement: () => scrollElement,
    estimateSize: () => rowHeight,
    getItemKey: (index) => rows[index].key,
    overscan: 3,
    scrollMargin: listOffset,
    rangeExtractor,
    useFlushSync: false,
  });
  const virtualItems = virtualizer.getVirtualItems();
  const focusRow = useCallback(
    (index: number, lastControl: boolean) => {
      pendingFocus.current = { index, lastControl };
      setFocusedIndex(index);
      virtualizer.scrollToIndex(index, { align: "auto" });
    },
    [virtualizer],
  );
  useImperativeHandle(ref, () => ({ focusRow, count: rows.length }), [
    focusRow,
    rows.length,
  ]);
  const observeGeometry = useCallback(() => {
    if (!scrollElement || !listRef.current) return;
    const paneRect = scrollElement.getBoundingClientRect();
    const listRect = listRef.current.getBoundingClientRect();
    const offset = listRect.top - paneRect.top + scrollElement.scrollTop;
    setListOffset((previous) =>
      Math.abs(previous - offset) < 0.5 ? previous : offset,
    );
  }, [scrollElement]);
  const measureRow = useCallback(() => {
    if (measuredRow.current) return;
    const row = listRef.current?.querySelector<HTMLElement>(
      ".search-virtual-row",
    );
    const measured = row?.getBoundingClientRect().height ?? 0;
    if (measured <= 0) return;
    measuredRow.current = true;
    setMeasuredRowHeight(measured);
    onRowHeight?.(measured);
    virtualizer.measure();
  }, [onRowHeight, virtualizer]);
  useLayoutEffect(() => {
    if (!scrollElement || !listRef.current) return;
    const measure = () => {
      observeGeometry();
      measureRow();
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(scrollElement);
    observer.observe(listRef.current);
    return () => observer.disconnect();
  }, [
    observeGeometry,
    scrollElement,
    rows,
    method,
    rowHeight,
    virtualizer,
    measureRow,
  ]);
  const focusBoundary = useCallback(
    (event: KeyboardEvent<HTMLDivElement>, index: number) => {
      const direction = event.shiftKey ? -1 : 1;
      const adjacent = index + direction;
      const controls =
        event.currentTarget.querySelectorAll<HTMLElement>("button, a[href]");
      const active = document.activeElement;
      const atBoundary = event.shiftKey
        ? controls.item(0) === active
        : controls.item(controls.length - 1) === active;
      if (event.key !== "Tab" || !atBoundary) return;
      if (adjacent < 0 || adjacent >= rows.length) {
        setFocusedIndex(null);
        if (focusedIndex === index && onBoundaryFocus(direction as -1 | 1))
          event.preventDefault();
        return;
      }
      if (!virtualItems.some((item) => item.index === adjacent)) {
        event.preventDefault();
        focusRow(adjacent, direction < 0);
      }
    },
    [rows.length, virtualItems, focusedIndex, onBoundaryFocus, focusRow],
  );
  const completePendingFocus = useCallback((element: HTMLDivElement | null) => {
    if (!element || !pendingFocus.current) return;
    const { index, lastControl } = pendingFocus.current;
    if (Number(element.dataset.index) !== index) return;
    const controls = element.querySelectorAll<HTMLElement>("button, a[href]");
    (lastControl
      ? controls.item(controls.length - 1)
      : controls.item(0)
    )?.focus();
    pendingFocus.current = null;
  }, []);

  return (
    <div
      className="list search-list search-virtual-list"
      role="list"
      ref={listRef}
      data-method={method}
      style={{ height: virtualizer.getTotalSize(), position: "relative" }}
    >
      {virtualItems.map((item) => {
        const row = rows[item.index];
        return (
          <div
            key={item.key}
            ref={(element) => {
              virtualizer.measureElement(element);
              measureRow();
              completePendingFocus(element);
            }}
            data-index={item.index}
            role="listitem"
            aria-posinset={item.index + 1}
            aria-setsize={rows.length}
            className="search-virtual-row"
            data-result-id={row.key}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              transform: `translateY(${item.start - listOffset}px)`,
            }}
            onFocus={() => setFocusedIndex(item.index)}
            onBlur={(event) => {
              if (
                !event.currentTarget.contains(
                  event.relatedTarget as Node | null,
                )
              )
                setFocusedIndex(null);
            }}
            onKeyDown={(event) => focusBoundary(event, item.index)}
          >
            {row.render({
              isFirst: item.index === 0,
              isLast: item.index === rows.length - 1,
              onInteractionChange: (active) =>
                setInteractionIndex(active ? item.index : null),
            })}
          </div>
        );
      })}
    </div>
  );
}

/** Render one virtualized search tier. */
export const SearchTierList = forwardRef<
  SearchTierListHandle,
  Omit<SearchTierListProps, "ref">
>((props, ref) => <SearchTierListView {...props} ref={ref} />);
