import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { useStudio, useT } from "../store";
import type { Model, Shot } from "../types";
import type { Runner } from "./Workspaces";
import { Button, Field } from "./ui";

type Candidate = {
  id: string;
  name: string;
  credits: number;
  quality: number;
  unlimited: boolean;
};
type Suggestions = {
  items: Candidate[];
  available: number;
  unknown_pending: number;
  revision: number;
};
export function ModelPlanner({
  shot,
  kind,
  models,
  run,
}: {
  shot: Shot;
  kind: "image" | "video";
  models: Model[];
  run: Runner;
}) {
  const p = useStudio((s) => s.project)!,
    revision = useStudio((s) => s.revision),
    dirty = useStudio((s) => s.dirty),
    edit = useStudio((s) => s.editShot),
    t = useT();
  const [mode, setMode] = useState("economy"),
    [result, setResult] = useState<Suggestions | null>(null);
  const field = kind === "image" ? "image_model_id" : "model_id",
    selection = shot[field] || "gemini-3.0-nano-banana-pro";
  const eligible = models.filter((m) => m.kind === kind);
  return (
    <section className="surface model-planner">
      <div className="form-row">
        <Field
          label={
            kind === "image"
              ? t("Mô hình ảnh", "Image model")
              : t("Mô hình video", "Video model")
          }
        >
          <select
            value={selection}
            onChange={(e) => edit(shot.id, { [field]: e.target.value })}
          >
            {!eligible.some((m) => m.id === selection) && (
              <option value={selection}>{selection} · ?</option>
            )}
            {eligible.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
                {m.available ? "" : " · ?"}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("Ưu tiên đề xuất", "Recommendation mode")}>
          <select
            value={mode}
            onChange={(e) => {
              setMode(e.target.value);
              setResult(null);
            }}
          >
            <option value="economy">{t("Tiết kiệm", "Economy")}</option>
            <option value="balanced">{t("Cân bằng", "Balanced")}</option>
            <option value="quality">{t("Chất lượng", "Quality")}</option>
          </select>
        </Field>
      </div>
      <Button
        onClick={() =>
          run(async () =>
            setResult(
              await api(
                `/projects/${p.id}/shots/${shot.id}/recommendations?kind=${kind}&mode=${mode}`,
              ),
            ),
          )
        }
      >
        {t("So sánh mô hình phù hợp", "Compare eligible models")}
      </Button>
      {result && result.revision === revision && !dirty && (
        <div>
          <p>
            {t(
              "Credit khả dụng sau dự phòng và tác vụ chờ",
              "Credits after reserve and pending tasks",
            )}
            : {result.available}
            {!!result.unknown_pending &&
              ` · ${result.unknown_pending} ${t("tác vụ chưa biết giá", "unpriced pending tasks")}`}
          </p>
          {!result.items.length && (
            <p>
              {t(
                "Chưa có mô hình phù hợp với cấu hình đã xác nhận và ngân sách. Kiểm tra quyền sử dụng, giá và khả năng trong Cài đặt.",
                "No confirmed model fits the shot and budget. Review availability, pricing and capabilities in Settings.",
              )}
            </p>
          )}
          {result.items.map((m) => (
            <div className="version-row" key={m.id}>
              <span>
                {m.name} · {m.credits} credit · {m.quality}/5
              </span>
              <Button
                disabled={selection === m.id}
                onClick={() => edit(shot.id, { [field]: m.id })}
              >
                {selection === m.id
                  ? t("Đang dùng", "Selected")
                  : t("Chọn", "Select")}
              </Button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

type Report = {
  total: number;
  repeat_credits: number;
  unattributed: number;
  groups: Record<string, Record<string, number>>;
  rows: {
    id: string;
    title: string;
    actual: number;
    estimated: number | null;
    month: string;
    model: string;
  }[];
};
export function CreditReport() {
  const p = useStudio((s) => s.project)!,
    revision = useStudio((s) => s.revision),
    t = useT(),
    [group, setGroup] = useState("model");
  const { data, error } = useQuery<Report>({
    queryKey: ["credit-report", p.id, revision],
    queryFn: () => api(`/projects/${p.id}/credit-report`),
  });
  return (
    <section className="surface">
      <h2>{t("Báo cáo credit thực dùng", "Actual credit usage")}</h2>
      {error && <p role="alert">{error.message}</p>}
      {data && (
        <>
          <p>
            {t("Tổng đã ghi nhận", "Total recorded")}: {data.total} credit
          </p>
          {data.repeat_credits > 0 && (
            <p>
              {t("Chi phí các lượt tạo lại", "Repeat generation costs")}:{" "}
              {data.repeat_credits} credit
            </p>
          )}
          {!!data.unattributed && (
            <p>
              {t(
                "Credit từ số dư đã nhập",
                "Credits carried in from imported records",
              )}
              : {data.unattributed}
            </p>
          )}
          {!data.rows.length ? (
            <p>
              {t(
                "Chưa có kết quả tạo nào được ghi phí.",
                "No completed generations have recorded charges.",
              )}
            </p>
          ) : (
            <>
              <Field label={t("Nhóm chi phí theo", "Group costs by")}>
                <select
                  value={group}
                  onChange={(e) => setGroup(e.target.value)}
                >
                  {[
                    ["model", t("Mô hình", "Model")],
                    ["scene", t("Cảnh", "Scene")],
                    ["month", t("Tháng (UTC)", "Month (UTC)")],
                    ["version", t("Lượt tạo", "Generation version")],
                  ].map(([k, v]) => (
                    <option value={k} key={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </Field>
              {Object.entries(data.groups[group]).map(([k, v]) => (
                <div key={k} className="version-row">
                  <span>{k}</span>
                  <b>{v} credit</b>
                </div>
              ))}
              <details>
                <summary>
                  {t("Chi phí từng lần tạo", "Per-generation charges")}
                </summary>
                {data.rows.map((r) => (
                  <div className="version-row" key={r.id}>
                    <span>
                      {r.title} · {r.model} · {r.month}
                    </span>
                    <b>
                      {r.estimated ?? "?"} → {r.actual ?? "?"}
                    </b>
                  </div>
                ))}
              </details>
            </>
          )}
        </>
      )}
    </section>
  );
}
