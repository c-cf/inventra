import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Notice } from "@/components/Notice";

describe("Notice", () => {
  it("shows nothing without a message", () => {
    render(<Notice message="" onDismiss={() => {}} />);

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("adds the message to a live region that is already on the page, so it is announced", () => {
    const { container, rerender } = render(<Notice message="" onDismiss={() => {}} />);
    const region = container.querySelector('[aria-live="polite"]');
    expect(region).toBeInTheDocument();

    rerender(<Notice message="Added Mouse (MS-002)." onDismiss={() => {}} />);

    expect(region).toContainElement(screen.getByRole("status"));
    expect(screen.getByRole("status")).toHaveTextContent("Added Mouse (MS-002).");
  });

  it("can be dismissed", async () => {
    const onDismiss = vi.fn();
    render(<Notice message="Added Mouse (MS-002)." onDismiss={onDismiss} />);

    await userEvent.setup().click(screen.getByRole("button", { name: "Dismiss" }));

    expect(onDismiss).toHaveBeenCalledOnce();
  });
});
