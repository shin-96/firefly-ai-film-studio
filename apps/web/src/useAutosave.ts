import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import { useStudio } from "./store";
import type { ProjectState } from "./types";
export function useAutosave(onError: (error: unknown) => void) {
  const project = useStudio((s) => s.project),
    dirty = useStudio((s) => s.dirty),
    revision = useStudio((s) => s.revision);
  const pending = useRef<Promise<void> | null>(null),
    [saving, setSaving] = useState(false);
  const flush = useCallback(async () => {
    if (pending.current) {
      await pending.current;
      return;
    }
    const work = async () => {
      setSaving(true);
      try {
        while (useStudio.getState().dirty) {
          const s = useStudio.getState();
          if (!s.project) break;
          const snapshot = s.project;
          const result = await api<ProjectState>(`/projects/${snapshot.id}`, {
            method: "PUT",
            body: JSON.stringify({ project: snapshot, revision: s.revision }),
          });
          useStudio.getState().acknowledge(snapshot, result);
        }
      } finally {
        setSaving(false);
      }
    };
    const job = Promise.resolve().then(work);
    pending.current = job;
    try {
      await job;
    } finally {
      pending.current = null;
    }
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const timer = setTimeout(() => void flush().catch(onError), 900);
    return () => clearTimeout(timer);
  }, [project, dirty, revision, flush, onError]);
  useEffect(() => {
    const guard = (e: BeforeUnloadEvent) => {
      if (useStudio.getState().dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, []);
  return { flush, saving };
}
