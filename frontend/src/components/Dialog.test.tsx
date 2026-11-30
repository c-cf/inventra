import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { Dialog } from "@/components/Dialog";

/** A page with a button that opens a small form in the dialog. */
function Harness({ onClose = () => {} }: { onClose?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      {open && (
        <Dialog
          title="Add product"
          description="Fill in the new product."
          onClose={() => {
            onClose();
            setOpen(false);
          }}
        >
          <label htmlFor="harness-sku">SKU</label>
          <input id="harness-sku" />
          <button type="submit">Create product</button>
        </Dialog>
      )}
    </>
  );
}

async function openDialog() {
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Open" }));
  return user;
}

describe("Dialog", () => {
  it("is a modal dialog named by its title and described by its description", async () => {
    render(<Harness />);
    await openDialog();

    const dialog = screen.getByRole("dialog", { name: "Add product" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveAccessibleDescription("Fill in the new product.");
  });

  it("puts the focus on its first field when it opens", async () => {
    render(<Harness />);
    await openDialog();

    expect(screen.getByLabelText("SKU")).toHaveFocus();
  });

  it("puts the focus on the field marked data-autofocus rather than the first one", () => {
    render(
      <Dialog title="Adjust stock" onClose={() => {}}>
        <label htmlFor="harness-product">Product</label>
        <select id="harness-product" />
        <label htmlFor="harness-change">Stock change</label>
        <input id="harness-change" data-autofocus />
      </Dialog>,
    );

    expect(screen.getByLabelText("Stock change")).toHaveFocus();
  });

  it("focuses itself when it holds no field", async () => {
    render(
      <Dialog title="History" onClose={() => {}}>
        <p>No movements.</p>
      </Dialog>,
    );

    expect(screen.getByRole("dialog", { name: "History" })).toHaveFocus();
  });

  it("closes on Escape and gives the focus back to what opened it", async () => {
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    const user = await openDialog();

    await user.keyboard("{Escape}");

    expect(onClose).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open" })).toHaveFocus();
  });

  it("closes with its close button", async () => {
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    const user = await openDialog();

    await user.click(screen.getByRole("button", { name: "Close" }));

    expect(onClose).toHaveBeenCalledOnce();
  });

  it("closes on a click outside the dialog but not on one inside it", async () => {
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    const user = await openDialog();

    await user.click(screen.getByLabelText("SKU"));
    expect(onClose).not.toHaveBeenCalled();

    await user.click(screen.getByTestId("dialog-backdrop"));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("keeps Tab and Shift+Tab inside the dialog", async () => {
    render(<Harness />);
    const user = await openDialog();
    const close = screen.getByRole("button", { name: "Close" });
    const submit = screen.getByRole("button", { name: "Create product" });

    submit.focus();
    await user.tab();
    expect(close).toHaveFocus();

    await user.tab({ shift: true });
    expect(submit).toHaveFocus();
  });

  it("stops the page behind it from scrolling while it is open", async () => {
    render(<Harness />);
    const user = await openDialog();

    expect(document.body.style.overflow).toBe("hidden");

    await user.keyboard("{Escape}");
    expect(document.body.style.overflow).toBe("");
  });
});
