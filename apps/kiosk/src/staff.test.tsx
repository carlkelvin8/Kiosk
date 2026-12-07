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
  it("staff can flag printer and paper problems, and they are remembered for the next heartbeat", async () => {
    localStorage.removeItem("hairappHw");
    const user = userEvent.setup();
    render(<StaffPanel api={null} pin="1234" onClose={() => {}} />);
    await user.type(screen.getByLabelText("Staff PIN"), "1234");
    await user.click(screen.getByRole("button", { name: "Unlock" }));
    await user.click(screen.getByLabelText("Paper low"));
    await user.click(screen.getByLabelText("Printer problem"));
    expect(JSON.parse(localStorage.getItem("hairappHw")!)).toEqual({ printerOk: false, paperLow: true });
    await user.click(screen.getByLabelText("Paper low"));
    expect(JSON.parse(localStorage.getItem("hairappHw")!)).toEqual({ printerOk: false, paperLow: false });
  });
});
