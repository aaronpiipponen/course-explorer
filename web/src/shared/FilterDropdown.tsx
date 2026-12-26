/** One labeled dropdown for the search filter lists, whose options open in the shared course menu. */
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useEffect, useId, useRef, useState } from "react";
import { CHEVRON_ICON } from "./icons";
import { useMenuTap } from "./useMenuTap";
import "./filter-controls.css";

/** Render one labeled dropdown from the caller's options. The empty value is the caller's Any. */
export function FilterDropdown({
  label,
  value,
  options,
  onChange,
  scrollOnOpen,
}: {
  label: string;
  value: string;
  options: readonly { value: string; label: string }[];
  onChange: (value: string) => void;
  /** Start the open menu at this end, for a phone sheet whose order puts the default last. */
  scrollOnOpen?: "bottom";
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const tap = useMenuTap(open, setOpen);
  const selected = options.find((option) => option.value === value);
  useEffect(() => {
    if (!open || scrollOnOpen !== "bottom") return;
    const frame = requestAnimationFrame(() => {
      const element = menu.current;
      if (element) element.scrollTop = element.scrollHeight;
    });
    return () => cancelAnimationFrame(frame);
  }, [open, scrollOnOpen]);
  return (
    <div className="filter-select">
      <label htmlFor={id}>{label}</label>
      <DropdownMenu.Root modal={false} open={open} onOpenChange={setOpen}>
        <DropdownMenu.Trigger
          id={id}
          className="filter-dropdown"
          onClick={tap.onClick}
          onPointerDown={tap.onPointerDown}
          onPointerMove={tap.onPointerMove}
          onPointerCancel={tap.onPointerCancel}
        >
          <span>{selected?.label}</span>
          {CHEVRON_ICON}
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            ref={menu}
            className="course-menu filter-menu thin-scrollbar"
            side="bottom"
            align="start"
            sideOffset={3}
            updatePositionStrategy="always"
          >
            {options.map((option) => (
              <DropdownMenu.Item
                key={option.value}
                onSelect={() => onChange(option.value)}
              >
                {option.label}
                {option.value === value && <span aria-hidden="true">✓</span>}
              </DropdownMenu.Item>
            ))}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </div>
  );
}
