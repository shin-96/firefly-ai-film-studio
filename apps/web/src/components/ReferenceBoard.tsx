import { useState } from "react";
import { download } from "../api";
import { useStudio, useT } from "../store";
import type { Bible } from "../types";
import { AssetPreview } from "./MediaPreview";
import { Button, Field } from "./ui";
import type { Runner } from "./Workspaces";

const angles = [
  ["Front", "Chính diện"],
  ["Left profile", "Nghiêng trái"],
  ["Right profile", "Nghiêng phải"],
  ["Three-quarter front", "Ba phần tư trước"],
  ["Three-quarter rear", "Ba phần tư sau"],
  ["Back", "Sau lưng"],
  ["Full body", "Toàn thân"],
  ["Sitting", "Ngồi"],
  ["Walking", "Đi bộ"],
  ["Running", "Chạy"],
  ["Close-up", "Cận cảnh"],
  ["Extreme close-up", "Đặc tả"],
];
const expressions = [
  ["Neutral", "Trung tính"],
  ["Happy", "Vui"],
  ["Angry", "Giận"],
  ["Sad", "Buồn"],
  ["Confused", "Bối rối"],
  ["Surprised", "Ngạc nhiên"],
  ["Afraid", "Sợ"],
  ["Suspicious", "Nghi ngờ"],
  ["Embarrassed", "Xấu hổ"],
  ["Excited", "Hào hứng"],
  ["Speaking", "Đang nói"],
  ["Shouting", "Đang hét"],
];
const views = [
  ["Front", "Phía trước"],
  ["Reverse", "Góc ngược"],
  ["Left", "Trái"],
  ["Right", "Phải"],
  ["Wide", "Toàn cảnh"],
  ["Close", "Cận"],
  ["Ground-level", "Sát mặt đất"],
  ["Bird's-eye", "Từ trên cao"],
  ["POV", "Góc nhìn chủ thể"],
];
const review = [
  ["Pinned", "Đã ghim"],
  ["Rejected", "Loại khỏi lựa chọn"],
];
export function ReferenceBoard({
  record,
  kind,
  change,
  run,
}: {
  record: Bible;
  kind: "characters" | "environments" | "props";
  change: (patch: Partial<Bible>) => void;
  run: Runner;
}) {
  const p = useStudio((s) => s.project)!,
    t = useT();
  const [left, setLeft] = useState(""),
    [right, setRight] = useState("");
  const ids = [...new Set([record.master_asset_id, ...record.reference_ids])];
  const assets = ids
    .map((id) => p.assets.find((a) => a.id === id && a.media_type === "image"))
    .filter((a) => a !== undefined);
  if (!assets.length) return null;
  const first = assets.find((a) => a.id === left) || assets[0],
    second =
      assets.find((a) => a.id === right && a.id !== first.id) ||
      assets.find((a) => a.id !== first.id);
  function category(id: string, label: string, options: string[][]) {
    const existing = record.reference_labels?.[id] || [];
    const keys = options.map(([en]) => en);
    return (
      <Field label={label}>
        <select
          value={existing.find((v) => keys.includes(v)) || ""}
          onChange={(e) => {
            const labels = existing.filter((v) => !keys.includes(v));
            if (e.target.value) labels.push(e.target.value);
            change({
              reference_labels: { ...record.reference_labels, [id]: labels },
            });
          }}
        >
          <option value="">—</option>
          {options.map(([en, vi]) => (
            <option
              key={en}
              value={en}
              disabled={
                (en === "Rejected" && id === record.master_asset_id) ||
                (en === "Pinned" && !assets.find((a) => a.id === id)?.approved)
              }
            >
              {t(vi, en)}
            </option>
          ))}
        </select>
      </Field>
    );
  }
  const usage = p.shots.filter((s) =>
    kind === "characters"
      ? s.character_ids.includes(record.id)
      : kind === "environments"
        ? s.environment_id === record.id
        : s.prop_ids.includes(record.id),
  ).length;
  return (
    <section className="reference-board">
      <h3>{t("Đối chiếu ảnh tham chiếu", "Reference comparison")}</h3>
      <p className="muted">
        {usage} {t("phân cảnh dùng bản ghi này", "shots use this record")}
      </p>
      <div className="reference-pair">
        {[first, second].map(
          (a, i) =>
            a && (
              <div key={i}>
                <Field
                  label={
                    i
                      ? t("Ảnh đối chiếu", "Comparison image")
                      : t("Ảnh thứ nhất", "First image")
                  }
                >
                  <select
                    value={a.id}
                    onChange={(e) =>
                      i ? setRight(e.target.value) : setLeft(e.target.value)
                    }
                  >
                    {assets
                      .filter((x) => !i || x.id !== first.id)
                      .map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.name}
                        </option>
                      ))}
                  </select>
                </Field>
                <AssetPreview asset={a} projectId={p.id} />
                {category(
                  a.id,
                  t("Góc nhìn / tư thế", "View / pose"),
                  kind === "characters" ? angles : views,
                )}
                {kind === "characters" &&
                  category(a.id, t("Biểu cảm", "Expression"), expressions)}
                {category(
                  a.id,
                  t("Đánh giá tham chiếu", "Reference review"),
                  review,
                )}
              </div>
            ),
        )}
      </div>
      {Array.from({ length: Math.ceil(assets.length / 24) }, (_, i) => (
        <Button
          key={i}
          onClick={() =>
            run(() =>
              download(
                `/projects/${p.id}/bibles/${kind}/${record.id}/sheet?page=${i + 1}`,
                `${record.name}-${i + 1}.png`,
              ),
            )
          }
        >
          {t("Xuất bảng ảnh PNG", "Export contact sheet PNG")}
          {assets.length > 24 ? ` · ${i + 1}` : ""}
        </Button>
      ))}
    </section>
  );
}
