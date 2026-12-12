import { useState } from "react";
import { ListChecks } from "lucide-react";
import { api, jsonBody } from "../api";
import { useStudio, useT } from "../store";
import { useCameraLabel } from "../cameraLabels";
import type { Model, ProjectState, Shot } from "../types";
import { Button, Field, Modal } from "./ui";
import type { Runner } from "./Workspaces";

export function BatchEditor({
  shots,
  cameras,
  models,
  run,
}: {
  shots: Shot[];
  cameras: string[];
  models: Model[];
  run: Runner;
}) {
  const t = useT(),
    cameraLabel = useCameraLabel();
  const p = useStudio((s) => s.project)!;
  const [open, setOpen] = useState(false),
    [ids, setIds] = useState<string[]>([]);
  const [operation, setOperation] = useState("camera"),
    [value, setValue] = useState("");
  const labels = {
    camera: t("Đổi cỡ cảnh", "Change framing"),
    duration: t("Đổi thời lượng", "Set duration"),
    model_id: t("Gán mô hình video", "Assign video model"),
    image_model_id: t("Gán mô hình ảnh", "Assign image model"),
    reference: t("Thêm ảnh tham chiếu", "Add reference image"),
    compile: t("Biên dịch lại prompt", "Recompile prompts"),
    merge: t("Gộp các phân cảnh liền nhau", "Merge adjacent shots"),
  };
  const options =
    operation === "camera"
      ? cameras.map((c) => [c, cameraLabel(c)])
      : operation === "reference"
        ? p.assets
            .filter((a) => a.media_type === "image")
            .map((a) => [a.id, a.name])
        : models
            .filter(
              (m) => m.kind === (operation === "model_id" ? "video" : "image"),
            )
            .map((m) => [m.id, m.name]);
  const usesChoice = [
    "camera",
    "reference",
    "model_id",
    "image_model_id",
  ].includes(operation);
  const selected = shots.filter((s) => ids.includes(s.id));
  const apply = () => {
    if (
      (operation === "merge" || operation === "compile") &&
      !window.confirm(
        operation === "merge"
          ? t(
              "Gộp vào phân cảnh đầu tiên? Thời lượng và media sẽ được giữ trong phân cảnh này.",
              "Merge into the first shot? Its duration and media will include all selected shots.",
            )
          : t(
              "Thay prompt ảnh và video đã chọn bằng bản biên dịch mới?",
              "Replace the selected image and video prompts with newly compiled prompts?",
            ),
      )
    )
      return;
    void run(async () => {
      const state = useStudio.getState();
      const result = await api<ProjectState>(
        `/projects/${p.id}/shots/batch`,
        jsonBody({
          shot_ids: selected.map((s) => s.id),
          revision: state.revision,
          operation,
          value,
        }),
      );
      useStudio.getState().commitEdit(result);
      state.select(selected[0].id);
      setOpen(false);
    });
  };
  return (
    <>
      <Button
        className="batch-launch"
        onClick={() => {
          setIds([]);
          setOpen(true);
        }}
      >
        <ListChecks size={16} />
        {t("Sửa nhiều phân cảnh", "Edit multiple shots")}
      </Button>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title={t("Sửa nhiều phân cảnh", "Edit multiple shots")}
      >
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={selected.length === shots.length && !!shots.length}
            onChange={(e) =>
              setIds(e.target.checked ? shots.map((s) => s.id) : [])
            }
          />
          {t("Chọn tất cả đang hiển thị", "Select all visible shots")} (
          {shots.length})
        </label>
        <div className="batch-list">
          {shots.map((s) => (
            <label key={s.id}>
              <input
                type="checkbox"
                checked={ids.includes(s.id)}
                onChange={(e) =>
                  setIds(
                    e.target.checked
                      ? [...ids, s.id]
                      : ids.filter((id) => id !== s.id),
                  )
                }
              />
              <small>{s.scene_id}</small>
              {s.title}
            </label>
          ))}
        </div>
        <Field label={t("Thao tác nhóm", "Batch action")}>
          <select
            value={operation}
            onChange={(e) => {
              setOperation(e.target.value);
              setValue("");
            }}
          >
            {Object.entries(labels).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        {usesChoice && (
          <Field label={t("Giá trị mới", "New value")}>
            <select value={value} onChange={(e) => setValue(e.target.value)}>
              <option value="">—</option>
              {options.map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </Field>
        )}
        {operation === "duration" && (
          <Field label={t("Thời lượng (giây)", "Duration (seconds)")}>
            <input
              type="number"
              step="0.1"
              min="0.1"
              max="600"
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </Field>
        )}
        {operation === "merge" && (
          <p>
            {t(
              "Giữ cỡ cảnh, mô hình và bối cảnh của phân cảnh đầu tiên. Bản gộp sẽ cần duyệt lại.",
              "The first shot supplies the framing, model and environment. The merged shot will need review.",
            )}
          </p>
        )}
        <Button
          variant="default"
          disabled={
            !selected.length ||
            (usesChoice && !value) ||
            (operation === "duration" &&
              !(Number(value) > 0 && Number(value) <= 600)) ||
            (operation === "merge" && selected.length < 2)
          }
          onClick={apply}
        >
          {t("Áp dụng", "Apply")} ({selected.length})
        </Button>
      </Modal>
    </>
  );
}
