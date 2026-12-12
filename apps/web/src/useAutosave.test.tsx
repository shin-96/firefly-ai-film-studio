import { act, renderHook, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api } from "./api";
import { useAutosave } from "./useAutosave";
import { useStudio } from "./store";
import type { Project } from "./types";
vi.mock("./api", () => ({ api: vi.fn() }));
beforeEach(() => {
  vi.clearAllMocks();
  useStudio
    .getState()
    .hydrate({
      project: { id: "test", name: "Original" } as Project,
      revision: 1,
    });
});
afterEach(cleanup);
it("a flush with no changes does not prevent later saves", async () => {
  vi.mocked(api).mockImplementation(async (_path, init) => {
    const body = JSON.parse(init!.body as string);
    return { project: body.project, revision: body.revision + 1 };
  });
  const { result } = renderHook(() => useAutosave(vi.fn()));
  await act(() => result.current.flush());
  act(() =>
    useStudio.getState().edit((p) => {
      p.name = "Edited after clean flush";
    }),
  );
  await act(() => result.current.flush());
  expect(api).toHaveBeenCalledOnce();
  expect(useStudio.getState().revision).toBe(2);
  expect(useStudio.getState().dirty).toBe(false);
});
