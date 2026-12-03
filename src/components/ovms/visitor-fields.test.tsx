import { useState } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { VisitorFields, emptyVisitorInput } from "./visitor-fields";

beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Element.prototype.scrollIntoView = () => {};
});
afterEach(cleanup);

function Form() {
  const [values, setValues] = useState(emptyVisitorInput);
  return (
    <VisitorFields
      values={values}
      errors={{}}
      onChange={(patch) => setValues((old) => ({ ...old, ...patch }))}
    />
  );
}

describe("Visitor host picker", () => {
  it("opens the department list and keeps the selected department", async () => {
    render(<Form />);
    const picker = screen.getByRole("combobox", { name: /Person \/ department to visit/ });
    fireEvent.click(picker);
    fireEvent.click(await screen.findByRole("option", { name: "Records Section" }));
    expect(picker).toHaveTextContent("Records Section");
    await waitFor(() => expect(picker).toHaveAttribute("aria-expanded", "false"));
    fireEvent.click(picker);
    expect(await screen.findByRole("option", { name: "IT Support" })).toBeVisible();
  });

  it("filters departments and accepts a custom person", async () => {
    render(<Form />);
    const picker = screen.getByRole("combobox", { name: /Person \/ department to visit/ });
    fireEvent.click(picker);
    const search = await screen.findByPlaceholderText("Search or enter a person / department…");
    fireEvent.change(search, { target: { value: "Accounting" } });
    expect(await screen.findByRole("option", { name: "Accounting Office" })).toBeVisible();
    await waitFor(() =>
      expect(screen.queryByRole("option", { name: "Records Section" })).not.toBeInTheDocument(),
    );
    fireEvent.change(search, { target: { value: "Atty. Ramos" } });
    fireEvent.click(await screen.findByRole("option", { name: "Use “Atty. Ramos”" }));
    expect(picker).toHaveTextContent("Atty. Ramos");
  });
});
