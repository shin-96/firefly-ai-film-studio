import { afterEach, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Status, newShot, Storyboard } from "./Storyboard";
import { useStudio } from "../store";
import type { Project } from "../types";
afterEach(cleanup);
it("renders Vietnamese statuses and supports an English locale", () => {
  useStudio.getState().setLanguage("vi");
  const { rerender } = render(<Status status="image_review" />);
  expect(screen.getByText("Duyệt ảnh")).toBeVisible();
  useStudio.getState().setLanguage("en");
  rerender(<Status status="image_review" />);
  expect(screen.getByText("Image review")).toBeVisible();
});
it("filters shot search and selects a shot from the table", () => {
  useStudio.getState().setLanguage("vi");
  const a = { ...newShot(0), id: "a", title: "Mập ở cổng" },
    b = { ...newShot(1), id: "b", title: "Vằn đi qua" };
  useStudio
    .getState()
    .hydrate({
      project: { id: "test", shots: [a, b] } as Project,
      revision: 1,
    });
  render(<Storyboard view="table" search="Vằn" scene="" status="" />);
  expect(screen.queryByText("Mập ở cổng")).not.toBeInTheDocument();
  fireEvent.click(screen.getByText("Vằn đi qua"));
  expect(useStudio.getState().selected).toBe("b");
});
