import { useState } from "react";
import type { Model, PromptBlock } from "../types";
import { useStudio, useT } from "../store";
import { Button, Field, Modal } from "./ui";

export function PromptBlocks({ models }: { models: Model[] }) {
  const p = useStudio((s) => s.project)!,
    edit = useStudio((s) => s.edit),
    t = useT();
  const [draft, setDraft] = useState<PromptBlock | null>(null);
  const blocks = p.prompt_blocks || [];
  return (
    <section className="surface">
      <h2>{t("Mẫu prompt của dự án", "Project prompt templates")}</h2>
      {blocks.map((b) => (
        <div className="version-row" key={b.id}>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={b.enabled}
              onChange={(e) =>
                edit((p) => {
                  p.prompt_blocks!.find((v) => v.id === b.id)!.enabled =
                    e.target.checked;
                })
              }
            />
            {b.name}
          </label>
          <Button onClick={() => setDraft({ ...b })}>
            {t("Chỉnh sửa", "Edit")}
          </Button>
        </div>
      ))}
      <Button
        disabled={blocks.length >= 50}
        onClick={() =>
          setDraft({
            id: crypto.randomUUID(),
            name: "",
            kind: "image",
            model_id: "",
            text: "",
            enabled: true,
          })
        }
      >
        {t("Thêm mẫu prompt", "Add prompt template")}
      </Button>
      <Modal
        open={!!draft}
        onOpenChange={(v) => !v && setDraft(null)}
        title={t("Mẫu prompt", "Prompt template")}
      >
        {draft && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              edit((p) => {
                const blocks = (p.prompt_blocks ??= []);
                const i = blocks.findIndex((b) => b.id === draft.id);
                if (i < 0) blocks.push(draft);
                else blocks[i] = draft;
              });
              setDraft(null);
            }}
          >
            <Field label={t("Tên mẫu", "Template name")}>
              <input
                required
                maxLength={100}
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              />
            </Field>
            <div className="form-row">
              <Field label={t("Loại prompt", "Prompt type")}>
                <select
                  value={draft.kind}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      kind: e.target.value as "image" | "video",
                      model_id: "",
                    })
                  }
                >
                  <option value="image">{t("Ảnh", "Image")}</option>
                  <option value="video">Video</option>
                </select>
              </Field>
              <Field label={t("Áp dụng cho", "Apply to")}>
                <select
                  value={draft.model_id}
                  onChange={(e) =>
                    setDraft({ ...draft, model_id: e.target.value })
                  }
                >
                  <option value="">
                    {t("Mọi mô hình cùng loại", "All models of this type")}
                  </option>
                  {models
                    .filter((m) => m.kind === draft.kind)
                    .map((m) => (
                      <option value={m.id} key={m.id}>
                        {m.name}
                      </option>
                    ))}
                </select>
              </Field>
            </div>
            <Field
              label={t(
                "Nội dung thêm khi biên dịch",
                "Text appended on compilation",
              )}
            >
              <textarea
                rows={4}
                required
                maxLength={4000}
                value={draft.text}
                onChange={(e) => setDraft({ ...draft, text: e.target.value })}
              />
            </Field>
            <p className="muted">
              {t("Biến có thể dùng", "Available variables")} ·{" "}
              {
                "{shot}, {scene}, {camera}, {lens}, {duration}, {style}, {resolution}, {aspect_ratio}"
              }
            </p>
            <div className="actions">
              <Button
                type="submit"
                disabled={!draft.name.trim() || !draft.text.trim()}
                variant="default"
              >
                {t("Lưu mẫu", "Save template")}
              </Button>
              {blocks.some((b) => b.id === draft.id) && (
                <Button
                  type="button"
                  variant="danger"
                  onClick={() => {
                    if (
                      confirm(
                        t(
                          "Xóa mẫu prompt này?",
                          "Delete this prompt template?",
                        ),
                      )
                    ) {
                      edit((p) => {
                        p.prompt_blocks = p.prompt_blocks?.filter(
                          (b) => b.id !== draft.id,
                        );
                      });
                      setDraft(null);
                    }
                  }}
                >
                  {t("Xóa mẫu", "Delete template")}
                </Button>
              )}
            </div>
          </form>
        )}
      </Modal>
    </section>
  );
}
