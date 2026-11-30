"use client";

import {
  createContext,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import { isComposing } from "@/lib/keyboard";

const FIELDS = "input:not([disabled]), select:not([disabled]), textarea:not([disabled])";

const FOCUSABLE = [
  "a[href]",
  "button:not([disabled])",
  FIELDS,
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

/** Lets a form inside hold the dialog open; a no-op outside a dialog. */
const HoldContext = createContext<(held: boolean) => void>(() => {});

/**
 * For a form inside a Dialog: hold it open (`hold(true)`) while a request is out, so it
 * cannot be dismissed with the request still going (the user would think it was
 * cancelled), and let go (`hold(false)`) once the answer is in.
 */
export function useDialogHold(): (held: boolean) => void {
  return useContext(HoldContext);
}

type DialogProps = {
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
};

/**
 * A modal dialog over the page. The parent decides when it shows by mounting it
 * (`{open && <Dialog …/>}`), so a closed dialog's form starts empty next time.
 * It focuses the field marked `data-autofocus`, else its first field, else itself.
 */
export function Dialog({ title, description, onClose, children }: Readonly<DialogProps>) {
  const titleId = useId();
  const descriptionId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const field =
      panel.current?.querySelector<HTMLElement>("[data-autofocus]") ??
      panel.current?.querySelector<HTMLElement>(FIELDS);
    (field ?? panel.current)?.focus();

    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = overflow;
      opener?.focus();
    };
  }, []);

  function keepFocusInside(event: KeyboardEvent<HTMLDivElement>) {
    const focusable = [...(panel.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
    if (focusable.length === 0) return;

    // -1 when the focus is on the panel itself (or on something that is not focusable
    // by Tab): wrap from there too, or the browser moves it to the page behind.
    const index = focusable.indexOf(document.activeElement as HTMLElement);
    const target = event.shiftKey
      ? index <= 0 && focusable[focusable.length - 1]
      : (index === -1 || index === focusable.length - 1) && focusable[0];
    if (!target) return;

    event.preventDefault();
    target.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      if (isComposing(event)) return;
      event.stopPropagation();
      if (!held) onClose();
    } else if (event.key === "Tab") {
      keepFocusInside(event);
    }
  }

  // mousedown, not click: a text selection that ends outside the dialog must not close it.
  function handleBackdropMouseDown(event: MouseEvent<HTMLDivElement>) {
    const backdrop = event.currentTarget;
    if (event.target !== backdrop || held) return;
    // The backdrop scrolls a dialog taller than the window; a press on its scrollbar
    // (right of the client area) is scrolling, not a click outside.
    if (backdrop.clientWidth > 0 && event.clientX >= backdrop.clientWidth) return;
    onClose();
  }

  return (
    <div
      data-testid="dialog-backdrop"
      onMouseDown={handleBackdropMouseDown}
      onKeyDown={handleKeyDown}
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-zinc-950/50 p-4 backdrop-blur-[1px] sm:items-center"
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className="my-8 w-full max-w-lg rounded-xl bg-white shadow-xl ring-1 ring-zinc-200 outline-none dark:bg-zinc-950 dark:ring-zinc-800"
      >
        <div className="flex items-start justify-between gap-4 border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
          <div>
            <h2 id={titleId} className="text-base font-semibold">
              {title}
            </h2>
            {description && (
              <p id={descriptionId} className="mt-1 text-sm text-zinc-500">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            disabled={held}
            className="-m-1 rounded-md p-1 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-40 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" className="size-5">
              <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
            </svg>
          </button>
        </div>
        <div className="px-5 py-4">
          <HoldContext.Provider value={setHeld}>{children}</HoldContext.Provider>
        </div>
      </div>
    </div>
  );
}
