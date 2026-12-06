import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { initTheme } from "@hairapp/ui";
import { App } from "./App";

it("renders and toggles theme", async () => {
  initTheme({ allowUrl: true });
  render(<App />);
  expect(screen.getByText("Step 1 of 4 · Privacy")).toBeInTheDocument();
  await userEvent.click(screen.getAllByRole("button", { name: /switch to light mode/i })[0]);
  expect(document.documentElement.dataset.theme).toBe("light");
});
