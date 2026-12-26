/**
 * Render the one frame that every dialog in the web app shares: the overlay, the panel, the title,
 * the optional eyebrow and description, the body, and the footer.
 *
 * The footer holds the dismiss button followed by the ordered actions. Escape, a press on the
 * scrim and the dismiss button all call `onDismiss`, so a dismissal never reports a choice, and
 * only an action calls `onChoose`. The frame keeps no content of its own, so a caller that must
 * keep its content through the close animation holds that content itself.
 */
import type { ReactNode, Ref } from "react";
import * as Radix from "@radix-ui/react-dialog";
import { usePhoneTabsOnClose } from "./usePhoneTabsOnClose";

/** One footer action after the dismiss button, reporting its value through `onChoose`. */
export type DialogAction<V extends string> = {
  label: string;
  value: V;
  /** `primary` marks the confirming action. `neutral` marks the others. */
  tone?: "primary" | "neutral";
  disabled?: boolean;
};

/** Render one dialog frame with its title, body and footer while `open` is true. */
export function Dialog<V extends string = never>({
  open,
  title,
  description,
  eyebrow,
  size = "compact",
  children,
  dismissLabel,
  dismissRef,
  actions = [],
  busy = false,
  onDismiss,
  onChoose,
  returnFocus,
}: {
  open: boolean;
  title: string;
  description?: ReactNode;
  eyebrow?: string;
  size?: "compact" | "wide";
  children?: ReactNode;
  dismissLabel: string;
  dismissRef?: Ref<HTMLButtonElement>;
  actions?: readonly DialogAction<V>[];
  /** Disables the dismiss button and every action while a request is running. */
  busy?: boolean;
  onDismiss(): void;
  onChoose?(value: V): void;
  /** Runs instead of the default focus return when the dialog closes. */
  returnFocus?(): void;
}) {
  usePhoneTabsOnClose(open);
  return (
    <Radix.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onDismiss();
      }}
    >
      <Radix.Portal>
        <Radix.Overlay className="dialog-scrim" />
        <Radix.Content
          className={
            size === "compact"
              ? "dialog-panel dialog-panel-compact"
              : "dialog-panel"
          }
          onCloseAutoFocus={
            returnFocus &&
            ((event) => {
              event.preventDefault();
              returnFocus();
            })
          }
        >
          {eyebrow !== undefined && (
            <span className="dialog-eyebrow">// {eyebrow}</span>
          )}
          <Radix.Title>{title}</Radix.Title>
          {description !== undefined && (
            <Radix.Description>{description}</Radix.Description>
          )}
          {children}
          <div className="dialog-foot">
            <Radix.Close asChild>
              <button
                ref={dismissRef}
                className="dialog-cancel"
                type="button"
                disabled={busy}
              >
                {dismissLabel}
              </button>
            </Radix.Close>
            {actions.map((action) => (
              <button
                key={action.value}
                className={
                  action.tone === "primary" ? "dialog-confirm" : "dialog-cancel"
                }
                type="button"
                disabled={busy || action.disabled}
                onClick={() => onChoose?.(action.value)}
              >
                {action.label}
              </button>
            ))}
          </div>
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}
