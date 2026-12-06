import { render, screen } from "@testing-library/react";
import { App } from "./App";

it("renders the shell", () => {
  render(<App />);
  expect(screen.getByRole("heading", { name: "Overview" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Kiosks" })).toBeInTheDocument();
});
