import { beforeEach, describe, expect, it } from "vitest";
import { useStudio } from "./store";
import type { Project } from "./types";
const project = {
  id: "test",
  name: "Phim mới",
  description: "",
  shots: [],
  characters: [],
  environments: [],
  props: [],
  assets: [],
  timeline: [],
  subtitles: [],
} as unknown as Project;
beforeEach(() =>
  useStudio
    .getState()
    .hydrate({ project: structuredClone(project), revision: 1 }),
);
describe("local editing history", () => {
  it("undo and redo preserve the saved revision for optimistic concurrency", () => {
    useStudio.getState().edit((p) => {
      p.name = "Mập và Vằn";
    });
    expect(useStudio.getState().dirty).toBe(true);
    useStudio.getState().undo();
    expect(useStudio.getState().project?.name).toBe("Phim mới");
    useStudio.getState().redo();
    expect(useStudio.getState().project?.name).toBe("Mập và Vằn");
    expect(useStudio.getState().revision).toBe(1);
  });
  it("an autosave response never replaces a newer edit", () => {
    useStudio.getState().edit((p) => {
      p.name = "First";
    });
    const snapshot = useStudio.getState().project!;
    useStudio.getState().edit((p) => {
      p.name = "Second";
    });
    useStudio
      .getState()
      .acknowledge(snapshot, { project: snapshot, revision: 2 });
    expect(useStudio.getState().project?.name).toBe("Second");
    expect(useStudio.getState().dirty).toBe(true);
    expect(useStudio.getState().revision).toBe(2);
  });
  it("acknowledges the current snapshot and applies backend continuity flags", () => {
    useStudio.getState().edit((p) => {
      p.name = "Saved";
    });
    const snapshot = useStudio.getState().project!;
    useStudio
      .getState()
      .acknowledge(snapshot, {
        project: { ...snapshot, description: "Server validated" },
        revision: 2,
      });
    expect(useStudio.getState().dirty).toBe(false);
    expect(useStudio.getState().project?.description).toBe("Server validated");
  });
  it("a fresh edit clears the redo stack", () => {
    useStudio.getState().edit((p) => {
      p.name = "A";
    });
    useStudio.getState().undo();
    useStudio.getState().edit((p) => {
      p.name = "B";
    });
    expect(useStudio.getState().future).toHaveLength(0);
  });
});
