import { useState } from "react";
import { api } from "../api";
import { useStudio, useT } from "../store";
import type { Runner } from "./Workspaces";
import { Button, Field, Modal } from "./ui";
type Diff = { removed: string[]; added: string[] };
type Entry = { revision: number; image_prompt: Diff[]; video_prompt: Diff[] };

export function PromptHistory({
  shotId,
  kind,
  run,
}: {
  shotId: string;
  kind: "image" | "video";
  run: Runner;
}) {
  const p = useStudio((s) => s.project)!,
    t = useT();
  const [entries, setEntries] = useState<Entry[]>([]),
    [index, setIndex] = useState(0),
    [open, setOpen] = useState(false);
  const changes = entries[index]?.[`${kind}_prompt`] || [];
  return (
    <>
      <Button
        onClick={() =>
          run(async () => {
            setEntries(
              await api(`/projects/${p.id}/shots/${shotId}/prompt-history`),
            );
            setIndex(0);
            setOpen(true);
          })
        }
      >
        {t("So sánh phiên bản prompt", "Compare prompt versions")}
      </Button>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title={t("Thay đổi so với bản đã lưu", "Changes since saved version")}
      >
        {!!entries.length && (
          <Field label={t("Phiên bản đối chiếu", "Compare with revision")}>
            <select value={index} onChange={(e) => setIndex(+e.target.value)}>
              {entries.map((v, i) => (
                <option key={v.revision} value={i}>
                  v{v.revision}
                </option>
              ))}
            </select>
          </Field>
        )}
        {!changes.length && (
          <p>
            {t(
              "Chưa có khác biệt cho prompt này.",
              "No changes for this prompt.",
            )}
          </p>
        )}
        {changes.map((h, i) => (
          <div className="prompt-diff" key={i}>
            {h.removed.map((line, j) => (
              <del key={j}>− {line}</del>
            ))}
            {h.added.map((line, j) => (
              <ins key={j}>+ {line}</ins>
            ))}
          </div>
        ))}
      </Modal>
    </>
  );
}
