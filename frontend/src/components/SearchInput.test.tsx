import { act, fireEvent, render, screen } from "@testing-library/react";
import { Activity, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SEARCH_DELAY_MS, SearchInput } from "@/components/SearchInput";

// The debounce is checked on a fake clock. fireEvent, not user-event: Testing Library's
// async wrapper waits on a real setTimeout, which a faked one never fires under Vitest.

const onSearch = vi.fn<(query: string) => void>();

function Harness({ initial = "" }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <SearchInput
      label="Search products"
      placeholder="Search by name or SKU"
      value={value}
      onChange={setValue}
      onSearch={onSearch}
    />
  );
}

function box() {
  return screen.getByRole("searchbox", { name: "Search products" });
}

/** Type `text` one keystroke at a time. */
function type(text: string) {
  for (let end = 1; end <= text.length; end += 1) {
    fireEvent.change(box(), { target: { value: text.slice(0, end) } });
  }
}

function wait(ms: number) {
  act(() => vi.advanceTimersByTime(ms));
}

beforeEach(() => {
  vi.useFakeTimers();
  onSearch.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("SearchInput", () => {
  it("is a labelled search box inside a search landmark", () => {
    render(<Harness />);

    expect(box()).toHaveAttribute("placeholder", "Search by name or SKU");
    expect(box()).toHaveAttribute("maxLength", "100"); // the API refuses longer text
    expect(screen.getByRole("search")).toContainElement(box());
  });

  it("searches for the trimmed text once typing pauses, not on every keystroke", () => {
    render(<Harness />);

    type(" key ");
    wait(SEARCH_DELAY_MS - 1);
    expect(onSearch).not.toHaveBeenCalled();

    wait(1);
    expect(onSearch).toHaveBeenCalledExactlyOnceWith("key");
  });

  it("searches at once on Enter, without a second search when the pause ends", () => {
    render(<Harness />);

    type("key");
    fireEvent.submit(box());
    expect(onSearch).toHaveBeenCalledExactlyOnceWith("key");

    wait(SEARCH_DELAY_MS);
    expect(onSearch).toHaveBeenCalledOnce();
  });

  it("shows a clear button only while there is text", () => {
    render(<Harness />);
    expect(screen.queryByRole("button", { name: "Clear search" })).not.toBeInTheDocument();

    type("k");

    expect(screen.getByRole("button", { name: "Clear search" })).toBeInTheDocument();
  });

  it("clears the text and searches for everything at once with the clear button", () => {
    render(<Harness initial="key" />);

    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));

    expect(box()).toHaveValue("");
    expect(box()).toHaveFocus();
    expect(onSearch).toHaveBeenCalledExactlyOnceWith("");
  });

  it("clears the text with Escape", () => {
    render(<Harness initial="key" />);

    fireEvent.keyDown(box(), { key: "Escape" });

    expect(box()).toHaveValue("");
    expect(onSearch).toHaveBeenCalledExactlyOnceWith("");
  });

  it("does nothing on Escape when there is no text", () => {
    render(<Harness />);

    fireEvent.keyDown(box(), { key: "Escape" });

    expect(onSearch).not.toHaveBeenCalled();
  });

  it("drops a pending search that a clear replaces", () => {
    render(<Harness />);

    type("key");
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    wait(SEARCH_DELAY_MS);

    expect(onSearch).toHaveBeenCalledExactlyOnceWith("");
  });

  it("runs a search still waiting when the page is hidden, so the list matches the box on return", () => {
    // Next.js keeps a page mounted in a hidden <Activity> when the user leaves it.
    const page = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <Harness />
      </Activity>
    );
    const { rerender } = render(page("visible"));

    type("key");
    rerender(page("hidden"));

    expect(onSearch).toHaveBeenCalledExactlyOnceWith("key");
    wait(SEARCH_DELAY_MS);
    expect(onSearch).toHaveBeenCalledOnce();
  });

  it("waits for an input method to finish composing before searching", () => {
    render(<Harness />);

    fireEvent.compositionStart(box());
    type("ㄓ"); // Zhuyin still being composed
    wait(SEARCH_DELAY_MS);
    expect(onSearch).not.toHaveBeenCalled();

    fireEvent.change(box(), { target: { value: "中" } });
    fireEvent.compositionEnd(box());
    wait(SEARCH_DELAY_MS);
    expect(onSearch).toHaveBeenCalledExactlyOnceWith("中");
  });

  it("leaves Escape to an input method that is composing", () => {
    render(<Harness initial="key" />);

    fireEvent.keyDown(box(), { key: "Escape", isComposing: true });

    expect(box()).toHaveValue("key");
    expect(onSearch).not.toHaveBeenCalled();
  });
});
