import { create } from "zustand";
import type { Project, ProjectState, Shot } from "./types";
interface StudioStore {
  project: Project | null;
  revision: number;
  dirty: boolean;
  selected: string;
  history: Project[];
  future: Project[];
  language: "vi" | "en";
  theme: "dark" | "light";
  hydrate: (state: ProjectState) => void;
  commitEdit: (state: ProjectState) => void;
  edit: (mutate: (p: Project) => void) => void;
  editShot: (id: string, patch: Partial<Shot>) => void;
  select: (id: string) => void;
  undo: () => void;
  redo: () => void;
  acknowledge: (snapshot: Project, state: ProjectState) => void;
  setLanguage: (v: "vi" | "en") => void;
  setTheme: (v: "dark" | "light") => void;
}
export const useStudio = create<StudioStore>((set, get) => ({
  project: null,
  revision: 0,
  dirty: false,
  selected: "S001",
  history: [],
  future: [],
  language: (localStorage.getItem("language") as "vi" | "en") || "vi",
  theme: (localStorage.getItem("theme") as "dark" | "light") || "dark",
  hydrate: (state) =>
    set({
      project: state.project,
      revision: state.revision,
      dirty: false,
      history: [],
      future: [],
    }),
  commitEdit: (state) =>
    set((s) => ({
      project: state.project,
      revision: state.revision,
      dirty: false,
      future: [],
      history: s.project ? [...s.history.slice(-39), s.project] : [],
    })),
  edit: (mutate) => {
    const p = get().project;
    if (!p) return;
    const draft = structuredClone(p);
    mutate(draft);
    set({
      project: draft,
      dirty: true,
      history: [...get().history.slice(-39), p],
      future: [],
    });
  },
  editShot: (id, patch) =>
    get().edit((p) => {
      const s = p.shots.find((s) => s.id === id);
      if (s) Object.assign(s, patch);
    }),
  select: (selected) => set({ selected }),
  undo: () => {
    const { history, project, future } = get();
    if (!history.length || !project) return;
    set({
      project: history.at(-1)!,
      history: history.slice(0, -1),
      future: [project, ...future],
      dirty: true,
    });
  },
  redo: () => {
    const { history, project, future } = get();
    if (!future.length || !project) return;
    set({
      project: future[0],
      history: [...history, project],
      future: future.slice(1),
      dirty: true,
    });
  },
  acknowledge: (snapshot, state) =>
    set((s) => ({
      revision: state.revision,
      project: s.project === snapshot ? state.project : s.project,
      dirty: s.project !== snapshot,
    })),
  setLanguage: (language) => {
    localStorage.setItem("language", language);
    set({ language });
  },
  setTheme: (theme) => {
    localStorage.setItem("theme", theme);
    set({ theme });
  },
}));
export function useT() {
  const language = useStudio((s) => s.language);
  return (vi: string, en: string) => (language === "vi" ? vi : en);
}
