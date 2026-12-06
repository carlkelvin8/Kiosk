import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { StaffPanel } from "./components/StaffPanel";

describe("staff panel", () => {
  it("locks out after 5 wrong PINs, even for the right PIN", async () => {
    const user = userEvent.setup();
    render(<StaffPanel api={null} pin="1234" onClose={() => {}} />);
    for (let i = 0; i < 5; i++) {
      await user.type(screen.getByLabelText("Staff PIN"), "0000");
      await user.click(screen.getByRole("button", { name: "Unlock" }));
    }
    expect(screen.getByRole("alert")).toHaveTextContent(/too many tries/i);
    await user.type(screen.getByLabelText("Staff PIN"), "1234");
    await user.click(screen.getByRole("button", { name: "Unlock" }));
    expect(screen.queryByText(/demo mode/i)).not.toBeInTheDocument();
  });
  it("unlocks with the right PIN", async () => {
    const user = userEvent.setup();
    render(<StaffPanel api={null} pin="1234" onClose={() => {}} />);
    await user.type(screen.getByLabelText("Staff PIN"), "1234");
    await user.click(screen.getByRole("button", { name: "Unlock" }));
    expect(screen.getByText(/demo mode/i)).toBeInTheDocument();
  });
});
