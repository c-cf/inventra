"use client";

import { type FormEvent, type KeyboardEvent, useId, useRef } from "react";

import { isComposing } from "@/lib/keyboard";
import { useDebouncer } from "@/lib/useDebouncer";

/** How long typing must pause before the search goes out. */
export const SEARCH_DELAY_MS = 300;

/** The API refuses longer search text. */
const MAX_LENGTH = 100;

type SearchInputProps = {
  /** The box's accessible name, e.g. "Search products". */
  label: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  /** The trimmed text: once typing pauses, or at once on Enter, clear or Escape. */
  onSearch: (query: string) => void;
  /** A search is on its way; shows a spinner in place of the magnifier. */
  busy?: boolean;
};

/** A search box that searches as you type, with a clear button. */
export function SearchInput({
  label,
  placeholder,
  value,
  onChange,
  onSearch,
  busy = false,
}: Readonly<SearchInputProps>) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  // An input method (Zhuyin, Pinyin) is composing: its text is not what the user means yet.
  const composing = useRef(false);
  const debouncer = useDebouncer(SEARCH_DELAY_MS);

  function handleChange(next: string) {
    onChange(next);
    if (composing.current) return;
    debouncer.later(() => onSearch(next.trim()));
  }

  function clear() {
    onChange("");
    debouncer.now(() => onSearch(""));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    debouncer.now(() => onSearch(value.trim()));
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Escape" || value === "" || isComposing(event)) return;
    event.preventDefault();
    clear();
  }

  return (
    <form role="search" onSubmit={handleSubmit} className="relative w-full sm:max-w-sm">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-zinc-400">
        {busy ? (
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="size-4 animate-spin">
            <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
            <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          </svg>
        ) : (
          <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" className="size-4">
            <path
              fillRule="evenodd"
              d="M9 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM2 9a7 7 0 1 1 12.45 4.39l3.08 3.08a.75.75 0 1 1-1.06 1.06l-3.08-3.08A7 7 0 0 1 2 9Z"
              clipRule="evenodd"
            />
          </svg>
        )}
      </span>
      <input
        ref={input}
        id={id}
        type="search"
        value={value}
        placeholder={placeholder}
        maxLength={MAX_LENGTH}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => handleChange(event.target.value)}
        onCompositionStart={() => {
          composing.current = true;
        }}
        onCompositionEnd={(event) => {
          composing.current = false;
          handleChange(event.currentTarget.value);
        }}
        onKeyDown={handleKeyDown}
        className="w-full rounded-md border border-zinc-300 bg-white py-2 pr-9 pl-9 text-sm shadow-sm outline-none placeholder:text-zinc-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:ring-indigo-900 [&::-webkit-search-cancel-button]:appearance-none"
      />
      {value !== "" && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => {
            clear();
            input.current?.focus();
          }}
          className="absolute inset-y-0 right-0 flex items-center pr-3 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
        >
          <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" className="size-4">
            <path d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM8.28 7.22a.75.75 0 0 0-1.06 1.06L8.94 10l-1.72 1.72a.75.75 0 1 0 1.06 1.06L10 11.06l1.72 1.72a.75.75 0 1 0 1.06-1.06L11.06 10l1.72-1.72a.75.75 0 0 0-1.06-1.06L10 8.94 8.28 7.22Z" />
          </svg>
        </button>
      )}
    </form>
  );
}
