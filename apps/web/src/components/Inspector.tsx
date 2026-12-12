import { useState } from "react";
import {
  Copy,
  Lock,
  ImagePlus,
  Check,
  ChevronDown,
  Clapperboard,
  Camera,
  ScanLine,
} from "lucide-react";
import { PromptHistory } from "./PromptHistory";
import { FireflySend } from "./FireflySend";
import { api } from "../api";
import { useStudio, useT } from "../store";
import { useCameraLabel } from "../cameraLabels";
import type { Model, ProjectState } from "../types";
import { Button, Field } from "./ui";
import { statusLabels } from "./Storyboard";
export function Inspector({
  models,
  cameras,
  run,
  importMedia,
  generationKind,
  showTransfer = true,
}: {
  models: Model[];
  cameras: { shots: string[]; movements: string[]; lenses: number[] };
  run: (work: () => Promise<any>) => Promise<void>;
  importMedia: () => void;
  generationKind: "image" | "video";
  showTransfer?: boolean;
}) {
  const p = useStudio((s) => s.project)!,
    selected = useStudio((s) => s.selected),
    edit = useStudio((s) => s.edit),
    editShot = useStudio((s) => s.editShot),
    t = useT(),
    cameraLabel = useCameraLabel();
  const shot = p.shots.find((s) => s.id === selected) || p.shots[0];
  const [tab, setTab] = useState("details"),
    [promptType, setPromptType] = useState<"image" | "video">("image");
  if (!shot)
    return (
      <aside className="inspector">
        <p>
          {t(
            "Chọn hoặc tạo phân cảnh để chỉnh sửa.",
            "Select or create a shot to edit.",
          )}
        </p>
      </aside>
    );
  const patch = (value: Parameters<typeof editShot>[1]) =>
    editShot(shot.id, value);
  const latestVisual = p.assets
    .filter(
      (a) =>
        shot.asset_ids.includes(a.id) &&
        ["image", "video"].includes(a.media_type),
    )
    .at(-1);
  const approve = () => {
    if (!latestVisual) {
      window.alert(
        t(
          "Nhập kết quả thật trước khi duyệt.",
          "Import an actual result before approving.",
        ),
      );
      return;
    }
    edit((p) => {
      const s = p.shots.find((s) => s.id === shot.id)!;
      s.status = "approved";
      s.needs_review = false;
      for (const a of p.assets) if (a.id === latestVisual.id) a.approved = true;
    });
  };
  return (
    <aside className="inspector">
      <div className="inspector-heading">
        <span>
          <ScanLine size={15} />
          {t("Chi tiết phân cảnh", "Shot inspector")}
        </span>
        <span className="mono">
          {String(p.shots.indexOf(shot) + 1).padStart(3, "0")} /{" "}
          {p.shots.length}
        </span>
      </div>
      <div className="inspector-tabs">
        {[
          ["details", t("Thông tin", "Details")],
          ["prompt", "Prompt"],
          ["references", t("Tham chiếu", "References")],
        ].map(([key, label]) => (
          <button
            key={key}
            className={tab === key ? "active" : ""}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="inspector-scroll">
        <div className="inspector-shot">
          <span className="eyebrow">
            {shot.scene_id} <ChevronDown size={12} />
          </span>
          <input
            className="title-input"
            value={shot.title}
            onChange={(e) => patch({ title: e.target.value })}
          />
          <p>
            {t(
              "Mọi thay đổi được tự động lưu cục bộ.",
              "Changes are automatically saved locally.",
            )}
          </p>
        </div>
        {tab === "details" && (
          <>
            <Field label={t("Mô tả phân cảnh", "Shot description")}>
              <textarea
                rows={3}
                value={shot.description}
                onChange={(e) => patch({ description: e.target.value })}
              />
            </Field>
            <div className="form-row">
              <Field label={t("Thời lượng (giây)", "Duration (seconds)")}>
                <input
                  type="number"
                  min="0.1"
                  max="600"
                  step="0.1"
                  value={shot.duration}
                  onChange={(e) => {
                    if (+e.target.value > 0)
                      patch({ duration: +e.target.value });
                  }}
                />
              </Field>
              <Field label={t("Trạng thái", "Status")}>
                <select
                  value={shot.status}
                  onChange={(e) => patch({ status: e.target.value })}
                >
                  {Object.entries(statusLabels).map(([key, label]) => (
                    <option
                      key={key}
                      value={key}
                      disabled={
                        ["approved", "completed", "image_approved"].includes(
                          key,
                        ) &&
                        !p.assets.some(
                          (a) =>
                            shot.asset_ids.includes(a.id) &&
                            a.approved &&
                            (key === "image_approved"
                              ? a.media_type === "image"
                              : ["image", "video"].includes(a.media_type)),
                        )
                      }
                    >
                      {t(...label)}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="section-label">
              <Camera size={14} />
              {t("MÁY QUAY", "CAMERA")}
            </div>
            <Field label={t("Cỡ cảnh", "Shot type")}>
              <select
                value={shot.camera}
                onChange={(e) => patch({ camera: e.target.value })}
              >
                {cameras.shots.map((s) => (
                  <option key={s} value={s}>
                    {cameraLabel(s)}
                  </option>
                ))}
              </select>
            </Field>
            <div className="form-row">
              <Field label={t("Ống kính", "Lens")}>
                <select
                  value={shot.lens}
                  onChange={(e) => patch({ lens: +e.target.value })}
                >
                  {cameras.lenses.map((l) => (
                    <option key={l} value={l}>
                      {l} mm
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t("Chuyển động", "Movement")}>
                <select
                  value={shot.movement}
                  onChange={(e) => patch({ movement: e.target.value })}
                >
                  {cameras.movements.map((m) => (
                    <option key={m} value={m}>
                      {cameraLabel(m)}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="camera-diagram">
              <svg viewBox="0 0 240 65">
                <path
                  d="M20 27h24v20H20zM44 31l12-6v22l-12-6M80 37h64"
                  fill="none"
                  stroke="#8b83a3"
                  strokeWidth="1.5"
                />
                <path
                  d="m132 31 12 6-12 6"
                  fill="none"
                  stroke="#a48be8"
                  strokeWidth="1.5"
                />
                <ellipse
                  cx="194"
                  cy="23"
                  rx="9"
                  ry="10"
                  fill="none"
                  stroke="#8b83a3"
                />
                <path
                  d="M177 57v-8q0-16 17-16t17 16v8"
                  fill="none"
                  stroke="#8b83a3"
                />
              </svg>
              <span>
                {cameraLabel(shot.movement)} · {shot.lens}mm
              </span>
            </div>
            <Field label={t("Ánh sáng", "Lighting")}>
              <input
                value={shot.lighting}
                onChange={(e) => patch({ lighting: e.target.value })}
              />
            </Field>
            <Field label={t("Lời thoại tiếng Việt", "Vietnamese dialogue")}>
              <textarea
                rows={2}
                value={shot.dialogue}
                onChange={(e) => patch({ dialogue: e.target.value })}
              />
            </Field>
            <Field label={t("Hành động (tiếng Anh)", "Action (English)")}>
              <textarea
                rows={3}
                value={shot.action}
                onChange={(e) => patch({ action: e.target.value })}
              />
            </Field>
            <div className="section-label">
              <Clapperboard size={14} />
              {t("TẠO NỘI DUNG", "GENERATION")}
            </div>
            <Field label={t("Mô hình ảnh", "Image model")}>
              <select
                value={shot.image_model_id || "gemini-3.0-nano-banana-pro"}
                onChange={(e) => patch({ image_model_id: e.target.value })}
              >
                {models
                  .filter((m) => m.kind === "image")
                  .map((m) => (
                    <option value={m.id} key={m.id}>
                      {m.name}
                      {m.available ? "" : " · ?"}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label={t("Mô hình video", "Video model")}>
              <select
                value={shot.model_id}
                onChange={(e) => patch({ model_id: e.target.value })}
              >
                {models
                  .filter((m) => m.kind === "video")
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                      {m.available ? "" : " · ?"}
                    </option>
                  ))}
              </select>
            </Field>
            <div className="notice">
              {t(
                "Giá và quyền sử dụng cần xác nhận trong Cài đặt.",
                "Confirm pricing and entitlement in Settings.",
              )}
            </div>
          </>
        )}
        {tab === "prompt" && (
          <>
            <div className="segmented">
              <button
                className={promptType === "image" ? "active" : ""}
                onClick={() => setPromptType("image")}
              >
                {t("Ảnh", "Image")}
              </button>
              <button
                className={promptType === "video" ? "active" : ""}
                onClick={() => setPromptType("video")}
              >
                Video
              </button>
            </div>
            <Field
              label={t(
                "Prompt tiếng Anh · có thể chỉnh sửa",
                "English prompt · editable",
              )}
            >
              <textarea
                className="prompt-editor"
                rows={22}
                value={shot[`${promptType}_prompt`]}
                onChange={(e) =>
                  patch({ [`${promptType}_prompt`]: e.target.value })
                }
              />
            </Field>
            <PromptHistory
              key={shot.id}
              shotId={shot.id}
              kind={promptType}
              run={run}
            />
            <div className="prompt-count">
              {shot[`${promptType}_prompt`].length} / 8000
            </div>
            <Button
              onClick={() =>
                run(async () => {
                  await navigator.clipboard.writeText(
                    shot[`${promptType}_prompt`],
                  );
                })
              }
            >
              <Copy size={14} />
              {t("Sao chép prompt", "Copy prompt")}
            </Button>
            <Button
              variant="ghost"
              onClick={() =>
                run(async () => {
                  const result = await api<{ image: string; video: string }>(
                    `/projects/${p.id}/prompts/${shot.id}`,
                  );
                  patch({
                    image_prompt: result.image,
                    video_prompt: result.video,
                  });
                })
              }
            >
              {t("Biên dịch lại từ thông tin", "Recompile from shot data")}
            </Button>
            <p className="muted">
              {t(
                "Prompt ảnh khóa danh tính và bố cục. Prompt video ưu tiên hành động, thời gian và chuyển động máy.",
                "Image prompts lock identity and composition. Video prompts focus on timed action and camera motion.",
              )}
            </p>
          </>
        )}
        {tab === "references" && (
          <>
            <div className="section-label">
              <Lock size={14} />
              {t("KHÓA DANH TÍNH", "IDENTITY LOCK")}
            </div>
            {p.characters.map((c) => (
              <label className="character-check" key={c.id}>
                <input
                  type="checkbox"
                  checked={shot.character_ids.includes(c.id)}
                  onChange={(e) =>
                    patch({
                      character_ids: e.target.checked
                        ? [...shot.character_ids, c.id]
                        : shot.character_ids.filter((id) => id !== c.id),
                    })
                  }
                />
                <div>
                  <strong>{c.name}</strong>
                  <small>{c.description}</small>
                </div>
                <Lock size={12} />
              </label>
            ))}
            <Field label={t("Bối cảnh", "Environment")}>
              <select
                value={shot.environment_id || ""}
                onChange={(e) =>
                  patch({ environment_id: e.target.value || null })
                }
              >
                <option value="">—</option>
                {p.environments.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("Ảnh tham chiếu", "Reference images")}>
              <select
                multiple
                value={shot.reference_ids}
                onChange={(e) =>
                  patch({
                    reference_ids: Array.from(
                      e.target.selectedOptions,
                      (o) => o.value,
                    ),
                  })
                }
              >
                {p.assets
                  .filter((a) => a.media_type === "image")
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </select>
            </Field>
            <Button onClick={importMedia}>
              <ImagePlus size={14} />
              {t("Nhập ảnh / video", "Import image / video")}
            </Button>
            <p className="muted">
              {t(
                "Thay đổi ảnh gốc nhân vật sẽ đánh dấu phân cảnh liên quan để duyệt lại.",
                "Changing a master reference flags affected shots for review.",
              )}
            </p>
          </>
        )}
        {shot.needs_review && (
          <div className="notice warning">
            {t(
              "Thông tin hoặc tham chiếu đã thay đổi. Cần duyệt lại phân cảnh.",
              "Shot details or references changed. Review this shot.",
            )}
          </div>
        )}
      </div>
      <div className="inspector-footer">
        <Button
          onClick={approve}
          disabled={!latestVisual}
          title={
            latestVisual?.name ||
            t(
              "Nhập ảnh hoặc video trước khi duyệt",
              "Import an image or video before approval",
            )
          }
        >
          <Check size={14} />
          {t("Duyệt kết quả", "Approve result")}
        </Button>
        {showTransfer && (
          <FireflySend
            projectId={p.id}
            shot={shot}
            kind={generationKind}
            run={run}
          />
        )}
      </div>
    </aside>
  );
}
export type Hydrate = (state: ProjectState) => void;
