import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Plus,
  Copy,
  Upload,
  Download,
  Lock,
  Check,
  ExternalLink,
  Pause,
  Play,
  X,
  RefreshCw,
  ImagePlus,
  FileJson,
  ArrowLeft,
  ArrowRight,
  Volume2,
  Scissors,
  Archive,
  Film,
  FolderOpen,
  ShieldCheck,
  ChevronRight,
  Star,
} from "lucide-react";
import { api, download, jsonBody, saveBlob } from "../api";
import { useStudio, useT } from "../store";
import type { Asset, Bible, Model, ProjectState, Shot, Task } from "../types";
import { Button, Empty, Field, Modal } from "./ui";
import { ShotArt } from "./ShotArt";
import { PromptBlocks } from "./PromptBlocks";
import { ReferenceBoard } from "./ReferenceBoard";
import { DownloadInbox } from "./DownloadInbox";
import { Handoffs } from "./Handoffs";
import { CreditReport } from "./ModelPlanner";
import { FireflyThumbnail } from "./FireflyThumbnail";
import { AssetPreview } from "./MediaPreview";
import { newShot, ShotTimeline } from "./Storyboard";

export type Runner = (work: () => Promise<any>) => Promise<void>;
function AddAudio({ asset }: { asset: Asset }) {
  const edit = useStudio((s) => s.edit),
    t = useT();
  return (
    <Button
      disabled={!asset.metadata.duration}
      onClick={() =>
        edit((p) => {
          p.timeline.push({
            id: crypto.randomUUID(),
            asset_id: asset.id,
            shot_id: asset.shot_id,
            track: 1,
            start: 0,
            in_point: 0,
            duration: Math.min(7200, asset.metadata.duration),
            volume: 1,
            speed: 1,
          });
        })
      }
    >
      <Volume2 size={13} />
      {t("Thêm vào timeline", "Add to timeline")}
    </Button>
  );
}
export function useProject() {
  return useStudio((s) => s.project)!;
}
const projectSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string(),
});

export function Projects({
  onSelect,
  run,
}: {
  onSelect: (id: string) => void;
  run: Runner;
}) {
  const t = useT(),
    [show, setShow] = useState(false),
    [search, setSearch] = useState("");
  const [template, setTemplate] = useState("");
  const { data: projects = [], refetch } = useQuery<any[]>({
    queryKey: ["projects"],
    queryFn: () => api("/projects"),
  });
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof projectSchema>>({
    resolver: zodResolver(projectSchema),
    defaultValues: { name: "", description: "" },
  });
  return (
    <div className="page">
      <div className="page-title">
        <div>
          <span className="eyebrow">
            {t("KHÔNG GIAN SÁNG TẠO", "YOUR CREATIVE SPACE")}
          </span>
          <h1>{t("Những câu chuyện đang kể", "Stories in the making")}</h1>
          <p>
            {t(
              "Tất cả dự án được lưu trên máy của bạn.",
              "All projects are stored on your computer.",
            )}
          </p>
        </div>
        <Button variant="default" onClick={() => setShow(true)}>
          <Plus size={16} />
          {t("Dự án mới", "New project")}
        </Button>
      </div>
      <input
        className="search-input"
        placeholder={t("Tìm dự án…", "Search projects…")}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <div className="project-grid">
        {projects
          .filter((p) => p.name.toLowerCase().includes(search.toLowerCase()))
          .map((p) => (
            <article
              className={`project-card ${p.archived ? "archived" : ""}`}
              key={p.id}
            >
              <button className="project-art" onClick={() => onSelect(p.id)}>
                <ShotArt index={p.shots % 5} />
              </button>
              <div>
                <h3>{p.name}</h3>
                <p>{p.description}</p>
                <small>
                  {p.shots} {t("phân cảnh", "shots")} · v{p.revision}{" "}
                  {p.archived ? `· ${t("Đã lưu trữ", "Archived")}` : ""}
                </small>
                <div className="actions">
                  <Button onClick={() => onSelect(p.id)}>
                    <FolderOpen size={14} />
                    {t("Mở dự án", "Open")}
                  </Button>
                  <Button
                    title={t("Nhân đôi dự án", "Duplicate project")}
                    onClick={() =>
                      run(async () => {
                        const result = await api<ProjectState>(
                          `/projects/${p.id}/duplicate`,
                          jsonBody({}),
                        );
                        await refetch();
                        onSelect(result.project.id);
                      })
                    }
                  >
                    <Copy size={13} />
                  </Button>
                  <Button
                    title={t("Lưu trữ", "Archive")}
                    onClick={() => {
                      if (
                        confirm(
                          t("Lưu trữ dự án này?", "Archive this project?"),
                        )
                      )
                        void run(async () => {
                          await api(`/projects/${p.id}`, { method: "DELETE" });
                          await refetch();
                        });
                    }}
                  >
                    <Archive size={13} />
                  </Button>
                </div>
              </div>
            </article>
          ))}
      </div>
      <Modal
        open={show}
        onOpenChange={setShow}
        title={t("Bắt đầu một câu chuyện", "Start a story")}
      >
        <form
          onSubmit={handleSubmit((values) =>
            run(async () => {
              const result = await api<ProjectState>(
                template
                  ? `/projects?template_id=${encodeURIComponent(template)}`
                  : "/projects",
                jsonBody(values),
              );
              setShow(false);
              await refetch();
              onSelect(result.project.id);
            }),
          )}
        >
          <Field label={t("Tên dự án", "Project name")}>
            <input autoFocus {...register("name")} />
            {errors.name && (
              <small className="error">
                {t(
                  "Nhập tên dự án (1–200 ký tự).",
                  "Enter a project name (1–200 characters).",
                )}
              </small>
            )}
          </Field>
          <Field label={t("Mô tả", "Description")}>
            <textarea rows={3} {...register("description")} />
          </Field>
          <Field label={t("Dùng dự án làm mẫu", "Use project as template")}>
            <select
              value={template}
              onChange={(e) => setTemplate(e.target.value)}
            >
              <option value="">{t("Dự án trống", "Blank project")}</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
          {template && (
            <p className="muted">
              {t(
                "Sao chép hồ sơ nhân vật, bối cảnh, đạo cụ và thiết lập sản xuất.",
                "Copies character, environment and prop bibles and production settings.",
              )}
            </p>
          )}
          <Button type="submit" variant="default">
            {t("Tạo dự án", "Create project")}
            <ChevronRight size={14} />
          </Button>
        </form>
      </Modal>
    </div>
  );
}

export function BibleManager({
  kind,
  run,
}: {
  kind: "characters" | "environments" | "props";
  run: Runner;
}) {
  const p = useProject(),
    edit = useStudio((s) => s.edit),
    t = useT(),
    [selected, setSelected] = useState("");
  const records = p[kind],
    record = records.find((r) => r.id === selected) || records[0];
  const names = {
    characters: t("Nhân vật", "Characters"),
    environments: t("Bối cảnh", "Environments"),
    props: t("Đạo cụ", "Props"),
  };
  const change = (patch: Partial<Bible>) =>
    edit((p) => {
      const row = p[kind].find((r) => r.id === record?.id);
      if (row) Object.assign(row, patch);
    });
  const create = () => {
    const id = crypto.randomUUID();
    edit((p) =>
      p[kind].push({
        id,
        name: t("Chưa đặt tên", "Untitled"),
        description: "",
        identity_prompt: "",
        negative_constraints: "",
        attributes: {},
        locked: true,
        master_asset_id: null,
        reference_ids: [],
        version: 1,
      }),
    );
    setSelected(id);
  };
  return (
    <div className="page">
      <div className="page-title">
        <div>
          <span className="eyebrow">
            {t("BIBLE SẢN XUẤT", "PRODUCTION BIBLE")}
          </span>
          <h1>{names[kind]}</h1>
          <p>
            {t(
              "Một danh tính nhất quán, xuyên suốt mọi khung hình.",
              "One consistent identity, across every frame.",
            )}
          </p>
        </div>
        <Button variant="default" onClick={create}>
          <Plus size={15} />
          {t("Thêm mới", "Add new")}
        </Button>
      </div>
      <div className="bible-layout">
        <div className="bible-list">
          {records.map((c, i) => (
            <button
              key={c.id}
              className={c.id === record?.id ? "active" : ""}
              onClick={() => setSelected(c.id)}
            >
              <div className="bible-avatar">
                <ShotArt index={i + 1} character={i === 0 ? "map" : "van"} />
              </div>
              <span>
                <strong>{c.name}</strong>
                <small>
                  {Object.values(c.attributes).slice(0, 2).join(" · ") ||
                    c.description}
                </small>
              </span>
              {c.locked && <Lock size={13} />}
            </button>
          ))}
        </div>
        {record ? (
          <section className="bible-editor">
            <div className="bible-cover">
              {p.assets.some(
                (a) =>
                  a.id === record.master_asset_id && a.media_type === "image",
              ) ? (
                <AssetPreview
                  asset={p.assets.find((a) => a.id === record.master_asset_id)!}
                  projectId={p.id}
                />
              ) : (
                <>
                  <ShotArt
                    character={record.id === "van" ? "van" : "map"}
                    index={1}
                  />
                  <span>
                    {t(
                      "Phác thảo gốc · thay bằng ảnh chuẩn của bạn",
                      "Original previs · replace with your master image",
                    )}
                  </span>
                </>
              )}
            </div>
            <div className="form-row">
              <Field label={t("Tên", "Name")}>
                <input
                  value={record.name}
                  onChange={(e) => change({ name: e.target.value })}
                />
              </Field>
              <Field label={t("Khóa danh tính", "Lock identity")}>
                <select
                  value={String(record.locked)}
                  onChange={(e) =>
                    change({ locked: e.target.value === "true" })
                  }
                >
                  <option value="true">{t("Đã khóa", "Locked")}</option>
                  <option value="false">
                    {t("Có thể thay đổi", "Editable")}
                  </option>
                </select>
              </Field>
            </div>
            <Field label={t("Mô tả tiếng Việt", "Vietnamese description")}>
              <textarea
                rows={3}
                value={record.description}
                onChange={(e) => change({ description: e.target.value })}
              />
            </Field>
            <Field
              label={t(
                "Prompt danh tính (tiếng Anh)",
                "Identity prompt (English)",
              )}
            >
              <textarea
                rows={4}
                value={record.identity_prompt}
                onChange={(e) =>
                  change({
                    identity_prompt: e.target.value,
                    version: record.version + 1,
                  })
                }
              />
            </Field>
            <Field
              label={t("Ràng buộc không thay đổi", "Negative constraints")}
            >
              <textarea
                rows={2}
                value={record.negative_constraints}
                onChange={(e) =>
                  change({ negative_constraints: e.target.value })
                }
              />
            </Field>
            <div className="form-row">
              {Object.entries(record.attributes).map(([key, value]) => (
                <Field key={key} label={key}>
                  <input
                    value={value}
                    onChange={(e) =>
                      change({
                        attributes: {
                          ...record.attributes,
                          [key]: e.target.value,
                        },
                      })
                    }
                  />
                </Field>
              ))}
            </div>
            <Button
              onClick={() => {
                const key = prompt(
                  t("Tên thuộc tính mới", "New attribute name"),
                )?.trim();
                if (key && !Object.hasOwn(record.attributes, key))
                  change({ attributes: { ...record.attributes, [key]: "" } });
              }}
            >
              {t("Thêm thuộc tính", "Add attribute")}
            </Button>
            <Field label={t("Ảnh tham chiếu chuẩn", "Master reference")}>
              <select
                value={record.master_asset_id || ""}
                onChange={(e) =>
                  change({
                    master_asset_id: e.target.value || null,
                    version: record.version + 1,
                  })
                }
              >
                <option value="">
                  {t("Chưa có ảnh chuẩn", "No master reference")}
                </option>
                {p.assets
                  .filter((a) => a.media_type === "image")
                  .map((a) => (
                    <option
                      key={a.id}
                      value={a.id}
                      disabled={
                        !a.approved ||
                        record.reference_labels?.[a.id]?.includes("Rejected")
                      }
                    >
                      {a.name}
                      {a.approved
                        ? ""
                        : t(" · cần duyệt ở thư viện", " · approve in library")}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label={t("Các ảnh tham chiếu", "Reference collection")}>
              <select
                multiple
                value={record.reference_ids}
                onChange={(e) =>
                  change({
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
            <ReferenceBoard
              key={record.id}
              kind={kind}
              record={record}
              change={change}
              run={run}
            />
            <div className="actions">
              <Button
                onClick={() =>
                  run(() =>
                    navigator.clipboard.writeText(record.identity_prompt),
                  )
                }
              >
                <Copy size={14} />
                {t("Sao chép danh tính", "Copy identity")}
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  if (
                    confirm(
                      t(
                        "Xóa bản ghi này? Các phân cảnh cần được kiểm tra lại.",
                        "Delete this record? Affected shots will need review.",
                      ),
                    )
                  )
                    edit((p) => {
                      p[kind] = p[kind].filter((c) => c.id !== record.id);
                      p.shots.forEach((s) => {
                        if (
                          s.character_ids.includes(record.id) ||
                          s.environment_id === record.id ||
                          s.prop_ids.includes(record.id)
                        ) {
                          s.needs_review = true;
                          s.character_ids = s.character_ids.filter(
                            (id) => id !== record.id,
                          );
                          s.prop_ids = s.prop_ids.filter(
                            (id) => id !== record.id,
                          );
                          if (s.environment_id === record.id)
                            s.environment_id = null;
                        }
                      });
                    });
                }}
              >
                {t("Xóa bản ghi", "Delete record")}
              </Button>
            </div>
          </section>
        ) : (
          <Empty
            title={t("Xây dựng thế giới của bạn", "Build your world")}
            description={t(
              "Thêm bản ghi để bắt đầu.",
              "Add a record to get started.",
            )}
          >
            <Button onClick={create}>
              <Plus size={14} />
              {t("Thêm mới", "Add new")}
            </Button>
          </Empty>
        )}
      </div>
    </div>
  );
}

export function Director({ run }: { run: Runner }) {
  const [localModels, setLocalModels] = useState<string[] | null>(null),
    [localModel, setLocalModel] = useState(""),
    [generating, setGenerating] = useState(false);
  const p = useProject(),
    edit = useStudio((s) => s.edit),
    t = useT(),
    [json, setJson] = useState(""),
    [preview, setPreview] = useState<Shot[]>([]),
    [instruction, setInstruction] = useState(""),
    input = useRef<HTMLInputElement>(null);
  return (
    <div className="page">
      <div className="page-title">
        <div>
          <span className="eyebrow">
            {t("TỪ Ý TƯỞNG ĐẾN KHUNG HÌNH", "FROM IDEA TO FRAME")}
          </span>
          <h1>AI Director</h1>
          <p>
            {t(
              "Làm việc cùng AI bạn đã có. Không cần khóa API.",
              "Work with the AI you already use. No API key required.",
            )}
          </p>
        </div>
        <Button onClick={() => input.current?.click()}>
          <Upload size={14} />
          {t("Nhập kịch bản", "Import script")}
        </Button>
        <input
          hidden
          type="file"
          ref={input}
          accept=".txt,.md,.docx,.srt"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file)
              void run(async () => {
                const f = new FormData();
                f.append("file", file);
                const r = await api("/import/script", {
                  method: "POST",
                  body: f,
                });
                edit((p) => {
                  p.script = r.text;
                });
              });
            e.target.value = "";
          }}
        />
      </div>
      <div className="director-columns">
        <section className="surface">
          <div className="step">
            <b>01</b>
            <span>{t("Viết câu chuyện", "Write your story")}</span>
          </div>
          <textarea
            className="script-editor"
            rows={18}
            value={p.script}
            onChange={(e) =>
              edit((p) => {
                p.script = e.target.value;
              })
            }
            placeholder={t(
              "Một con mèo mập bị mắc đầu vào cổng sắt…",
              "A stocky cat gets its head stuck in an iron gate…",
            )}
          />
          <Button
            variant="default"
            onClick={() =>
              run(async () => {
                const r = await api(
                  "/director/instruction",
                  jsonBody({ text: p.script }),
                );
                setInstruction(r.instruction);
                await navigator.clipboard.writeText(r.instruction);
              })
            }
          >
            <Copy size={14} />
            {t("Tạo và sao chép chỉ dẫn", "Create & copy instruction")}
          </Button>
          <details className="local-director">
            <summary>
              {t("Dùng mô hình Ollama trên máy", "Use a local Ollama model")}
            </summary>
            <Button
              onClick={() =>
                run(async () => {
                  setLocalModels(null);
                  setLocalModel("");
                  const { models } = await api<{ models: string[] }>(
                    "/director/ollama/models",
                  );
                  setLocalModels(models);
                  setLocalModel(models[0] || "");
                })
              }
            >
              {t("Tìm mô hình đã cài", "Find installed models")}
            </Button>
            {localModels?.length === 0 && (
              <p>
                {t(
                  "Chưa có mô hình cục bộ phù hợp.",
                  "No eligible local models found.",
                )}
              </p>
            )}
            {!!localModels?.length && (
              <>
                <Field label={t("Mô hình Ollama", "Ollama model")}>
                  <select
                    value={localModel}
                    onChange={(e) => setLocalModel(e.target.value)}
                  >
                    {localModels.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </Field>
                <Button
                  disabled={generating || !p.script.trim()}
                  onClick={() =>
                    run(async () => {
                      setGenerating(true);
                      setPreview([]);
                      try {
                        const r = await api<{ shots: Shot[] }>(
                          "/director/ollama/draft",
                          jsonBody({ model: localModel, text: p.script }),
                        );
                        setJson(JSON.stringify(r, null, 2));
                        setPreview(r.shots);
                      } finally {
                        setGenerating(false);
                      }
                    })
                  }
                >
                  {generating
                    ? t("Đang tạo bản nháp…", "Drafting…")
                    : t("Tạo bản nháp để duyệt", "Generate draft for review")}
                </Button>
              </>
            )}
          </details>
          {instruction && (
            <details>
              <summary>
                {t("Xem chỉ dẫn JSON", "View JSON instruction")}
              </summary>
              <pre>{instruction}</pre>
            </details>
          )}
        </section>
        <section className="surface">
          <div className="step">
            <b>02</b>
            <span>
              {t("Dán phản hồi JSON từ AI", "Paste the AI JSON response")}
            </span>
          </div>
          <p className="muted">
            {t(
              "Dán chỉ dẫn vào ChatGPT hoặc AI khác. Sao chép JSON trả về vào đây.",
              "Paste the instruction into ChatGPT or another AI, then paste its JSON response here.",
            )}
          </p>
          <textarea
            rows={15}
            className="code-input"
            value={json}
            onChange={(e) => {
              setJson(e.target.value);
              setPreview([]);
            }}
            placeholder={
              '{"shots": [{"title": "Cổng sắt", "duration": 3, "action": "…"}]}'
            }
          />
          <Button
            onClick={() =>
              run(async () => {
                const r = await api(
                  "/director/validate",
                  jsonBody({ text: json }),
                );
                setPreview(r.shots);
              })
            }
          >
            <ShieldCheck size={15} />
            {t("Kiểm tra JSON", "Validate JSON")}
          </Button>
          {preview.length > 0 && (
            <div className="notice success">
              <p>
                {preview.length}{" "}
                {t(
                  "phân cảnh hợp lệ. Sẽ thêm vào storyboard.",
                  "valid shots. These will be appended to the storyboard.",
                )}
              </p>
              <Button
                variant="default"
                onClick={() => {
                  edit((p) => {
                    p.shots.push(
                      ...preview.map((s, i) => ({
                        ...s,
                        id: crypto.randomUUID(),
                        order: p.shots.length + i,
                      })),
                    );
                  });
                  setPreview([]);
                }}
              >
                {t("Nhập phân cảnh", "Import shots")}
              </Button>
            </div>
          )}
        </section>
      </div>
      <div className="notice">
        {t(
          "Bản nháp từ Ollama và JSON thủ công đều cần duyệt trước khi thêm vào storyboard.",
          "Review Ollama drafts and manually supplied JSON before adding shots to the storyboard.",
        )}
      </div>
    </div>
  );
}

export function Queue({
  tasks,
  run,
  refresh,
}: {
  tasks: Task[];
  run: Runner;
  refresh: () => Promise<any>;
}) {
  const p = useProject(),
    hydrate = useStudio((s) => s.hydrate),
    t = useT(),
    [filter, setFilter] = useState(""),
    [result, setResult] = useState<Task | null>(null),
    [asset, setAsset] = useState(""),
    [credits, setCredits] = useState("");
  const labels: Record<string, string> = {
    waiting_for_approval: t("Chờ xác nhận", "Waiting for approval"),
    waiting_for_provider: t(
      "Chờ thực hiện trên Firefly",
      "Waiting for Firefly",
    ),
    running: t("Đang xử lý", "Running"),
    completed: t("Hoàn tất", "Completed"),
    failed: t("Lỗi", "Failed"),
    paused: t("Tạm dừng", "Paused"),
    cancelled: t("Đã hủy", "Cancelled"),
    unknown: t("Cần đối chiếu", "Needs reconciliation"),
  };
  return (
    <div className="page">
      <div className="page-title">
        <div>
          <span className="eyebrow">
            {t("QUY TRÌNH CÓ KIỂM SOÁT", "A CONTROLLED WORKFLOW")}
          </span>
          <h1>{t("Hàng đợi sản xuất", "Production queue")}</h1>
          <p>
            {t(
              "Tác vụ thủ công chờ kết quả thật. Không tự động sử dụng credit.",
              "Manual tasks wait for real results. No credits are spent automatically.",
            )}
          </p>
        </div>
        <Button onClick={() => run(refresh)}>
          <RefreshCw size={14} />
          {t("Làm mới", "Refresh")}
        </Button>
      </div>
      <div className="actions">
        <select value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">{t("Tất cả trạng thái", "All statuses")}</option>
          {Object.entries(labels).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <a
          href="https://firefly.adobe.com/"
          target="_blank"
          rel="noreferrer"
          className="button button-secondary"
        >
          <ExternalLink size={14} />
          {t("Mở Adobe Firefly", "Open Adobe Firefly")}
        </a>
      </div>
      <Handoffs run={run} tasks={tasks} />
      {!tasks.length ? (
        <Empty
          title={t("Sẵn sàng cho lần tạo đầu tiên", "Ready for the first take")}
          description={t(
            "Chọn phân cảnh rồi bấm Chuẩn bị Firefly để thêm tác vụ.",
            "Select a shot and prepare it for Firefly to add a task.",
          )}
        />
      ) : (
        <div className="task-list">
          {tasks
            .filter((task) => !filter || task.status === filter)
            .map((task) => (
              <article key={task.id} className="task-row">
                <div className={`task-icon ${task.status}`}>
                  <Film size={18} />
                </div>
                <div className="task-info">
                  <strong>{task.title}</strong>
                  <small>
                    {task.shot_id} · {task.model_id || "FFmpeg"} · {task.kind}
                    {task.provider === "firefly-manual" &&
                      ` · v${task.version || 1}`}
                  </small>
                  <span>{labels[task.status] || task.status}</span>
                  {task.browser_prepared_at && (
                    <small>
                      {t(
                        "Đã điền prompt trên Firefly · chờ kết quả",
                        "Prompt filled in Firefly · awaiting result",
                      )}
                    </small>
                  )}
                  {task.settings && (
                    <small>
                      {task.settings.aspect_ratio} · {task.settings.resolution}
                      {task.settings.duration
                        ? ` · ${task.settings.duration}s`
                        : ""}
                    </small>
                  )}
                  {task.error && <p className="error">{task.error}</p>}
                  {task.warnings?.map((w, i) => (
                    <small key={i} className="warning-text">
                      {w}
                    </small>
                  ))}
                </div>
                <div className="task-price">
                  {task.estimated_credits == null
                    ? "?"
                    : task.estimated_credits}
                  <small>credits</small>
                </div>
                <div className="actions">
                  {task.provider === "firefly-manual" &&
                    ["completed", "cancelled", "failed"].includes(
                      task.status,
                    ) && (
                      <Button
                        onClick={() =>
                          run(async () => {
                            await api(
                              `/projects/${p.id}/queue`,
                              jsonBody({
                                shot_ids: [task.shot_id],
                                kind: task.kind,
                                previous_task_id: task.id,
                              }),
                            );
                            await refresh();
                          })
                        }
                      >
                        {t("Chuẩn bị lượt tiếp theo", "Prepare next take")}
                      </Button>
                    )}
                  {task.status === "waiting_for_approval" &&
                    task.provider === "firefly-manual" && (
                      <Button
                        onClick={() =>
                          run(() =>
                            api(
                              `/tasks/${task.id}/actions/approve`,
                              jsonBody({}),
                            ),
                          )
                        }
                      >
                        {t(
                          "Đã kiểm tra cấu hình và giá",
                          "Confirm settings and price",
                        )}
                      </Button>
                    )}
                  {task.prompt && (
                    <Button
                      title={t("Sao chép prompt", "Copy prompt")}
                      onClick={() =>
                        run(() => navigator.clipboard.writeText(task.prompt!))
                      }
                    >
                      <Copy size={14} />
                    </Button>
                  )}
                  {task.output && (
                    <Button
                      onClick={() =>
                        run(() =>
                          download(
                            `/tasks/${task.id}/download`,
                            "rough-cut.mp4",
                          ),
                        )
                      }
                    >
                      <Download size={14} />
                    </Button>
                  )}
                  {task.provider === "firefly-manual" &&
                    !["completed", "cancelled"].includes(task.status) && (
                      <>
                        <Button
                          disabled={
                            ![
                              "waiting_for_provider",
                              "waiting_for_approval",
                              "paused",
                            ].includes(task.status)
                          }
                          title={t("Tạm dừng / tiếp tục", "Pause / resume")}
                          onClick={() =>
                            run(async () => {
                              await api(
                                `/tasks/${task.id}/actions/${task.status === "paused" ? "resume" : "pause"}`,
                                jsonBody({}),
                              );
                              await refresh();
                            })
                          }
                        >
                          {task.status === "paused" ? (
                            <Play size={14} />
                          ) : (
                            <Pause size={14} />
                          )}
                        </Button>
                        <Button
                          title={t("Hủy tác vụ", "Cancel task")}
                          onClick={() => {
                            if (
                              confirm(t("Hủy tác vụ này?", "Cancel this task?"))
                            )
                              void run(async () => {
                                await api(
                                  `/tasks/${task.id}/actions/cancel`,
                                  jsonBody({}),
                                );
                                await refresh();
                              });
                          }}
                        >
                          <X size={14} />
                        </Button>
                        <Button
                          variant="default"
                          onClick={() => {
                            setResult(task);
                            setCredits("");
                            setAsset(p.assets.some(a=>a.id===task.candidate_asset_id) ? task.candidate_asset_id! : "");
                          }}
                        >
                          <Check size={14} />
                          {t("Nhập kết quả Firefly", "Import Firefly result")}
                        </Button>
                      </>
                    )}
                </div>
              </article>
            ))}
        </div>
      )}
      <Modal
        open={!!result}
        onOpenChange={(v) => !v && setResult(null)}
        title={
          t("Xác nhận kết quả thực tế", "Confirm an actual result") +
          " · " +
          (result?.shot_id || "") +
          " · " +
          (result?.title || "")
        }
      >
        {result && (
          <Field
            label={t(
              "Chọn tệp Firefly đã tải cho phân cảnh này",
              "Choose a Firefly download for this shot",
            )}
          >
            <input
              type="file"
              accept={
                result.kind === "image"
                  ? ".png,.jpg,.jpeg,.webp"
                  : ".mp4,.mov,.mkv,.webm"
              }
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const task = result;
                void run(async () => {
                  const form = new FormData();
                  form.append("file", file);
                  const state = await api<ProjectState & { asset: Asset }>(
                    `/tasks/${task.id}/import-file`,
                    { method: "POST", body: form },
                  );
                  hydrate(state);
                  setAsset(state.asset.id);
                });
              }}
            />
          </Field>
        )}
        {asset && <FireflyThumbnail projectId={p.id} assetId={asset} />}
        <Field
          label={t(
            "Tài sản đã nhập cho phân cảnh",
            "Imported asset for this shot",
          )}
        >
          <select value={asset} onChange={(e) => setAsset(e.target.value)}>
            <option value="">{t("Chọn tài sản", "Choose asset")}</option>
            {p.assets
              .filter(
                (a) =>
                  result &&
                  (!a.shot_id || a.shot_id === result.shot_id) &&
                  a.media_type === result.kind,
              )
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
          </select>
        </Field>
        <Field label={t("Credit thực tế đã dùng", "Actual credits used")}>
          <input
            type="number"
            min="0"
            value={credits}
            placeholder={t("Chưa biết", "Unknown")}
            step="any"
            onChange={(e) => setCredits(e.target.value)}
          />
        </Field>
        <Button
          variant="default"
          disabled={!asset}
          onClick={() =>
            run(async () => {
              hydrate(
                await api(
                  `/tasks/${result!.id}/result`,
                  jsonBody({
                    asset_id: asset,
                    actual_credits: credits === "" ? null : Number(credits),
                  }),
                ),
              );
              setResult(null);
              await refresh();
            })
          }
        >
          {t("Xác nhận và ghi sổ credit", "Confirm & record credits")}
        </Button>
      </Modal>
    </div>
  );
}

export function Library({
  run,
  importMedia,
  audioOnly = false,
}: {
  run: Runner;
  importMedia: () => void;
  audioOnly?: boolean;
}) {
  const p = useProject(),
    edit = useStudio((s) => s.edit),
    t = useT(),
    [search, setSearch] = useState(""),
    [kind, setKind] = useState(""),
    [favorites, setFavorites] = useState(false),
    [selected, setSelected] = useState<Asset | null>(null);
  const [missing, setMissing] = useState<string[]>([]),
    [scanned, setScanned] = useState(false),
    [restored, setRestored] = useState(0);
  const relinkInput = useRef<HTMLInputElement>(null),
    relinkId = useRef("");
  const assets = p.assets.filter(
    (a) =>
      (!audioOnly || a.media_type === "audio") &&
      (!kind || a.media_type === kind) &&
      (!favorites || a.favorite) &&
      `${a.name} ${a.tags.join(" ")}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <div className="page" onDragOver={(e) => e.preventDefault()}>
      <div className="page-title">
        <div>
          <span className="eyebrow">
            {t(
              "TÀI SẢN CỦA BẠN, TRÊN MÁY CỦA BẠN",
              "YOUR ASSETS, ON YOUR MACHINE",
            )}
          </span>
          <h1>
            {audioOnly
              ? t("Âm thanh", "Audio")
              : t("Thư viện tài sản", "Asset library")}
          </h1>
          <p>
            {t(
              "Ảnh, video và âm thanh. Bản gốc luôn được bảo toàn.",
              "Images, video and audio. Original files are preserved.",
            )}
          </p>
        </div>
        <Button variant="default" onClick={importMedia}>
          <Upload size={15} />
          {t("Nhập media", "Import media")}
        </Button>
      </div>
      <div className="filter-bar">
        <input
          placeholder={t("Tìm tên hoặc thẻ…", "Search names or tags…")}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">{t("Mọi định dạng", "All types")}</option>
          <option value="image">{t("Ảnh", "Image")}</option>
          <option value="video">Video</option>
          <option value="audio">{t("Âm thanh", "Audio")}</option>
        </select>
        <Button onClick={() => setFavorites(!favorites)}>
          <Star size={14} fill={favorites ? "currentColor" : "none"} />
          {t("Yêu thích", "Favorites")}
        </Button>
      </div>
      <div className="actions">
        <Button
          onClick={() =>
            run(async () => {
              setMissing(await api(`/projects/${p.id}/missing-assets`));
              setScanned(true);
            })
          }
        >
          {t("Kiểm tra tệp thiếu", "Check missing files")}
        </Button>
        {scanned && (
          <span>
            {missing.length}{" "}
            {t("tệp thiếu trong dự án", "missing project files")}
          </span>
        )}
      </div>
      <input
        type="file"
        hidden
        ref={relinkInput}
        onChange={(e) => {
          const file = e.target.files?.[0],
            id = relinkId.current;
          e.target.value = "";
          if (file)
            void run(async () => {
              const form = new FormData();
              form.append("file", file);
              await api(`/projects/${p.id}/assets/${id}/relink`, {
                method: "POST",
                body: form,
              });
              setMissing(await api(`/projects/${p.id}/missing-assets`));
              setRestored((n) => n + 1);
            });
        }}
      />
      {!audioOnly && <DownloadInbox key={p.id} run={run} />}
      {!assets.length ? (
        <Empty
          title={t(
            "Không gian cho những khung hình đầu tiên",
            "Room for the first frames",
          )}
          description={t(
            "Nhập kết quả tải từ Firefly, ảnh tham chiếu hoặc âm thanh. Chọn phân cảnh trước để gắn kết quả.",
            "Import Firefly downloads, reference images or audio. Select a shot first to associate results.",
          )}
        >
          <Button onClick={importMedia}>
            <ImagePlus size={15} />
            {t("Chọn tệp từ máy", "Choose local files")}
          </Button>
        </Empty>
      ) : (
        <div className="asset-grid">
          {assets.map((a) => (
            <article key={a.id} className="asset-card">
              <div className="asset-preview">
                {missing.includes(a.id) ? (
                  <Button
                    onClick={() => {
                      relinkId.current = a.id;
                      relinkInput.current?.click();
                    }}
                  >
                    {t("Liên kết lại bản gốc", "Relink original file")}
                  </Button>
                ) : (
                  <AssetPreview key={restored} asset={a} projectId={p.id} />
                )}
              </div>
              <div>
                <strong>{a.name}</strong>
                <small>
                  {a.media_type} · {(a.size / 1024 / 1024).toFixed(2)} MB ·{" "}
                  {a.shot_id || t("Tham chiếu", "Reference")}
                </small>
                <div className="actions">
                  {a.media_type === "audio" && <AddAudio asset={a} />}
                  <Button onClick={() => setSelected(a)}>
                    {t("Thông tin", "Details")}
                  </Button>
                  <Button
                    title={t("Yêu thích", "Favorite")}
                    onClick={() =>
                      edit((p) => {
                        const v = p.assets.find((x) => x.id === a.id)!;
                        v.favorite = !v.favorite;
                      })
                    }
                  >
                    <Star
                      size={13}
                      fill={a.favorite ? "currentColor" : "none"}
                    />
                  </Button>
                  <Button
                    disabled={a.approved}
                    onClick={() =>
                      edit((p) => {
                        p.assets.find((x) => x.id === a.id)!.approved = true;
                      })
                    }
                  >
                    <Check size={13} />
                    {a.approved
                      ? t("Đã duyệt", "Approved")
                      : t("Duyệt", "Approve")}
                  </Button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
      <Modal
        open={!!selected}
        onOpenChange={(v) => !v && setSelected(null)}
        title={selected?.name || ""}
      >
        {selected && (
          <>
            <pre>{JSON.stringify(selected.metadata, null, 2)}</pre>
            <Field
              label={t("Thẻ (phân cách dấu phẩy)", "Tags (comma-separated)")}
            >
              <input
                defaultValue={selected.tags.join(", ")}
                onBlur={(e) =>
                  edit((p) => {
                    p.assets.find((a) => a.id === selected.id)!.tags =
                      e.target.value
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean);
                  })
                }
              />
            </Field>
            <p className="muted mono">SHA-256: {selected.sha256}</p>
            <Button
              onClick={() =>
                run(() =>
                  download(
                    `/projects/${p.id}/assets/${selected.id}/frame?timestamp=0`,
                    `${selected.id}-frame.png`,
                  ),
                )
              }
              disabled={selected.media_type !== "video"}
            >
              <Download size={14} />
              {t("Xuất khung đầu PNG", "Export first frame PNG")}
            </Button>
          </>
        )}
      </Modal>
    </div>
  );
}

export function Inspection({ run }: { run: Runner }) {
  const p = useProject(),
    edit = useStudio((s) => s.edit),
    t = useT(),
    videos = p.assets.filter((a) => a.media_type === "video"),
    [selected, setSelected] = useState(""),
    [time, setTime] = useState(0),
    [rate, setRate] = useState(1),
    [zoom, setZoom] = useState(0),
    [analysis, setAnalysis] = useState<any>(null),
    video = useRef<HTMLVideoElement>(null);
  const asset = videos.find((a) => a.id === selected) || videos[0];
  const { data: url } = useQuery<{ url: string }>({
    queryKey: ["inspect-url", p.id, asset?.id],
    queryFn: () => api(`/projects/${p.id}/assets/${asset.id}/url`),
    enabled: !!asset,
  });
  useEffect(() => {
    setAnalysis(null);
    setTime(0);
  }, [selected]);
  const seek = (value: number) => {
    const stamp = Math.max(0, Math.min(value, asset?.metadata.duration || 0));
    if (video.current) video.current.currentTime = stamp;
    setTime(stamp);
  };
  const step = (direction: number) =>
    run(async () => {
      const stamps = await api<number[]>(
        `/projects/${p.id}/assets/${asset.id}/timestamps?start=${Math.max(0, time - 2)}`,
      );
      const value =
        direction > 0
          ? stamps.find((s) => s > time + 0.00001)
          : stamps.filter((s) => s < time - 0.00001).at(-1);
      if (value !== undefined) seek(value);
    });
  if (!asset)
    return (
      <div className="page">
        <Empty
          title={t("Kiểm tra từng khung hình", "Inspect every frame")}
          description={t(
            "Nhập một video vào thư viện để xem ở độ phân giải gốc, điều hướng theo PTS và kiểm tra chất lượng cục bộ.",
            "Import a video to inspect native resolution, navigate presentation timestamps and run local quality checks.",
          )}
        />
      </div>
    );
  return (
    <div className="page">
      <div className="page-title">
        <div>
          <span className="eyebrow">
            {t("PHÒNG KIỂM TRA HÌNH ẢNH", "IMAGE REVIEW ROOM")}
          </span>
          <h1>{t("Kiểm tra chất lượng", "Quality inspection")}</h1>
        </div>
        <select
          value={asset.id}
          onChange={(e) => {
            setSelected(e.target.value);
            setAnalysis(null);
          }}
        >
          {videos.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </div>
      <div
        className="native-viewer"
        style={{ maxHeight: 520, overflow: "auto" }}
      >
        {url && (
          <video
            ref={video}
            src={url.url}
            controls
            style={{
              width: zoom ? `${asset.metadata.width * zoom}px` : "100%",
              maxWidth: "none",
            }}
            onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
            onLoadedMetadata={() => {
              if (video.current) video.current.playbackRate = rate;
            }}
          />
        )}
      </div>
      <div className="viewer-controls">
        <Button
          title={t("Khung trước theo PTS", "Previous PTS frame")}
          onClick={() => void step(-1)}
        >
          <ArrowLeft size={15} />
        </Button>
        <input
          aria-label={t("Thời gian (giây)", "Timestamp (seconds)")}
          type="number"
          min="0"
          step="0.001"
          value={+time.toFixed(3)}
          onChange={(e) => seek(+e.target.value)}
        />
        <Button
          title={t("Khung sau theo PTS", "Next PTS frame")}
          onClick={() => void step(1)}
        >
          <ArrowRight size={15} />
        </Button>
        <select
          aria-label={t("Tốc độ phát", "Playback speed")}
          value={rate}
          onChange={(e) => {
            setRate(+e.target.value);
            if (video.current) video.current.playbackRate = +e.target.value;
          }}
        >
          {[0.1, 0.25, 0.5, 1, 2].map((r) => (
            <option key={r} value={r}>
              {r}×
            </option>
          ))}
        </select>
        <select
          aria-label="Zoom"
          value={zoom}
          onChange={(e) => setZoom(+e.target.value)}
        >
          <option value={0}>{t("Vừa khung", "Fit")}</option>
          {[1, 1.5, 2, 3].map((z) => (
            <option key={z} value={z}>
              {z * 100}%
            </option>
          ))}
        </select>
        <Button
          onClick={() =>
            run(() =>
              download(
                `/projects/${p.id}/assets/${asset.id}/frame?timestamp=${time}`,
                "frame.png",
              ),
            )
          }
        >
          <Download size={14} />
          PNG
        </Button>
        <Button
          onClick={() =>
            run(() =>
              download(
                `/projects/${p.id}/assets/${asset.id}/contact-sheet`,
                "contact-sheet.png",
              ),
            )
          }
        >
          {t("Tờ khung hình", "Contact sheet")}
        </Button>
      </div>
      <div className="metadata-row">
        {["width", "height", "duration", "codec", "fps", "bitrate"].map(
          (key) => (
            <div key={key}>
              <small>{key}</small>
              <strong>{asset.metadata[key] || "—"}</strong>
            </div>
          ),
        )}
      </div>
      <div className="actions">
        <Button
          variant="default"
          onClick={() =>
            run(async () =>
              setAnalysis(
                await api(`/projects/${p.id}/assets/${asset.id}/analysis`),
              ),
            )
          }
        >
          <ShieldCheck size={15} />
          {t("Phân tích cục bộ · 24 mẫu", "Analyze locally · 24 samples")}
        </Button>
        {analysis && (
          <>
            <Button
              onClick={() =>
                saveBlob(
                  new Blob([JSON.stringify(analysis, null, 2)], {
                    type: "application/json",
                  }),
                  "analysis.json",
                )
              }
            >
              <FileJson size={14} />
              JSON
            </Button>
            <Button
              onClick={() => {
                const cuts = [
                  0,
                  ...analysis.samples
                    .filter((s: any) => s.possible_cut && s.timestamp > 0)
                    .map((s: any) => s.timestamp),
                  asset.metadata.duration,
                ];
                edit((p) => {
                  for (let i = 0; i < cuts.length - 1; i++) {
                    const s = newShot(p.shots.length);
                    s.title = `${t("Tham chiếu", "Reference")} ${i + 1}`;
                    s.duration = Math.max(0.1, cuts[i + 1] - cuts[i]);
                    s.notes = `Heuristic cut proposal: ${cuts[i]}–${cuts[i + 1]}s; source ${asset.id}`;
                    p.shots.push(s);
                  }
                });
              }}
            >
              {t("Tạo đề xuất phân cảnh", "Create shot proposals")}
            </Button>
          </>
        )}
      </div>
      {analysis && (
        <>
          <div className="notice warning">
            {analysis.warning} ·{" "}
            {t(
              "Độ tin cậy: heuristic; cần người duyệt.",
              "Confidence: heuristic; manual review required.",
            )}
          </div>
          <div className="motion-chart">
            {analysis.samples.map((s: any, i: number) => (
              <div
                key={i}
                style={{ height: `${Math.max(3, s.motion_difference * 2)}px` }}
                title={`${s.timestamp}s · ${s.motion_difference}`}
              />
            ))}
          </div>
          <table>
            <thead>
              <tr>
                <th>{t("Thời gian", "Time")}</th>
                <th>{t("Độ sáng", "Brightness")}</th>
                <th>{t("Chuyển động", "Motion")}</th>
                <th>{t("Cảnh báo tiềm năng", "Potential flags")}</th>
              </tr>
            </thead>
            <tbody>
              {analysis.samples.map((s: any) => (
                <tr key={s.timestamp} onClick={() => seek(s.timestamp)}>
                  <td>{s.timestamp}s</td>
                  <td>{s.brightness}</td>
                  <td>{s.motion_difference}</td>
                  <td>{s.flags.join(", ") || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}

export function Timeline({ run }: { run: Runner }) {
  const p = useProject(),
    edit = useStudio((s) => s.edit),
    hydrate = useStudio((s) => s.hydrate),
    t = useT(),
    [selected, setSelected] = useState("");
  const clip = p.timeline.find((c) => c.id === selected);
  return (
    <div className="page">
      <div className="page-title">
        <div>
          <span className="eyebrow">
            {t("DỰNG KHÔNG PHÁ HỦY", "NON-DESTRUCTIVE EDITING")}
          </span>
          <h1>{t("Bàn dựng phim", "Editing desk")}</h1>
          <p>
            {t(
              "Timeline lưu thao tác dựng; tệp gốc không bị thay đổi.",
              "Edits are stored in a timeline; source files stay intact.",
            )}
          </p>
        </div>
        <Button
          variant="default"
          onClick={() => {
            if (
              !p.timeline.length ||
              confirm(
                t(
                  "Thay timeline bằng bản dựng từ tài sản đã duyệt?",
                  "Replace the timeline with approved storyboard media?",
                ),
              )
            )
              void run(async () =>
                hydrate(await api(`/projects/${p.id}/rough-cut`, jsonBody({}))),
              );
          }}
        >
          <Film size={14} />
          {t("Tạo bản dựng thô", "Build rough cut")}
        </Button>
      </div>
      <ShotTimeline project={p} large />
      <h3>
        {t("Clip dựng thực tế", "Actual edit clips")}{" "}
        <small>({p.timeline.length})</small>
      </h3>
      {!p.timeline.length ? (
        <Empty
          title={t("Chưa có clip được duyệt", "No approved clips yet")}
          description={t(
            "Nhập và duyệt ảnh hoặc video rồi tạo bản dựng thô. Storyboard phía trên là bản kế hoạch.",
            "Import and approve images or video, then build a rough cut. The storyboard above is the planning view.",
          )}
        />
      ) : (
        <div className="edit-clip-list">
          {p.timeline.map((c) => (
            <button
              key={c.id}
              onClick={() => setSelected(c.id)}
              className={c.id === selected ? "active" : ""}
            >
              <Film size={14} />
              <span>{p.assets.find((a) => a.id === c.asset_id)?.name}</span>
              <small>
                V{c.track + 1} · {c.start.toFixed(2)}s →{" "}
                {(c.start + c.duration).toFixed(2)}s
              </small>
            </button>
          ))}
        </div>
      )}
      {clip && (
        <section className="surface">
          <div className="form-row">
            {(
              [
                "start",
                "in_point",
                "duration",
                "speed",
                "volume",
                "track",
              ] as const
            ).map((key) => (
              <Field key={key} label={key}>
                <input
                  type="number"
                  min={key === "duration" ? 0.1 : 0}
                  step="0.1"
                  value={clip[key]}
                  onChange={(e) =>
                    edit((p) => {
                      p.timeline.find((c) => c.id === clip.id)![key] =
                        +e.target.value;
                    })
                  }
                />
              </Field>
            ))}
          </div>
          <div className="actions">
            <Button
              onClick={() =>
                edit((p) => {
                  const c = p.timeline.find((c) => c.id === clip.id)!;
                  const half = c.duration / 2;
                  const copy = {
                    ...c,
                    id: crypto.randomUUID(),
                    start: c.start + half,
                    in_point: c.in_point + half * c.speed,
                    duration: half,
                  };
                  c.duration = half;
                  p.timeline.push(copy);
                })
              }
            >
              <Scissors size={14} />
              {t("Chia đôi", "Split")}
            </Button>
            <Button
              onClick={() =>
                edit((p) => {
                  p.timeline.push({
                    ...clip,
                    id: crypto.randomUUID(),
                    start: Math.max(
                      ...p.timeline.map((c) => c.start + c.duration),
                    ),
                  });
                })
              }
            >
              <Copy size={14} />
              {t("Nhân đôi", "Duplicate")}
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                if (
                  confirm(
                    t("Xóa clip khỏi timeline?", "Remove this timeline clip?"),
                  )
                )
                  edit((p) => {
                    p.timeline = p.timeline.filter((c) => c.id !== clip.id);
                  });
              }}
            >
              {t("Xóa clip", "Delete clip")}
            </Button>
          </div>
        </section>
      )}
      <div className="notice">
        {t(
          "Xuất MP4 hỗ trợ V1 nối tiếp và trộn các track âm thanh với volume, trim và tốc độ. Gói ZIP giữ toàn bộ timeline.",
          "MP4 supports sequential V1 plus audio mixing, volume, trim and speed. ZIP preserves the complete timeline.",
        )}
      </div>
    </div>
  );
}

export function Subtitles({ run }: { run: Runner }) {
  const p = useProject(),
    edit = useStudio((s) => s.edit),
    t = useT(),
    input = useRef<HTMLInputElement>(null);
  return (
    <section className="surface subtitle-editor">
      <div className="section-heading">
        <h2>{t("Lời thoại & phụ đề", "Dialogue & subtitles")}</h2>
        <div className="actions">
          <Button onClick={() => input.current?.click()}>
            <Upload size={14} />
            SRT
          </Button>
          <Button
            onClick={() =>
              run(() =>
                download(`/projects/${p.id}/export/srt`, "subtitles.srt"),
              )
            }
          >
            <Download size={14} />
            SRT
          </Button>
          <Button
            onClick={() =>
              edit((p) => {
                const start = p.subtitles.at(-1)?.end || 0;
                p.subtitles.push({
                  id: crypto.randomUUID(),
                  start,
                  end: start + 3,
                  text: "",
                });
              })
            }
          >
            <Plus size={14} />
          </Button>
        </div>
      </div>
      <input
        ref={input}
        type="file"
        hidden
        accept=".srt"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file)
            void run(async () => {
              const f = new FormData();
              f.append("file", file);
              const subtitles = await api("/import/subtitles", {
                method: "POST",
                body: f,
              });
              if (
                !p.subtitles.length ||
                confirm(
                  t("Thay phụ đề hiện tại?", "Replace current subtitles?"),
                )
              )
                edit((p) => {
                  p.subtitles = subtitles;
                });
            });
          e.target.value = "";
        }}
      />
      <div className="subtitle-list">
        {p.subtitles.map((s, i) => (
          <div className="subtitle-row" key={s.id}>
            <span>{i + 1}</span>
            <input
              aria-label={t("Bắt đầu", "Start")}
              type="number"
              min="0"
              step="0.1"
              value={s.start}
              onChange={(e) =>
                edit((p) => {
                  p.subtitles.find((x) => x.id === s.id)!.start =
                    +e.target.value;
                })
              }
            />
            <span>→</span>
            <input
              aria-label={t("Kết thúc", "End")}
              type="number"
              min="0.1"
              step="0.1"
              value={s.end}
              onChange={(e) =>
                edit((p) => {
                  p.subtitles.find((x) => x.id === s.id)!.end = +e.target.value;
                })
              }
            />
            <input
              aria-label={t("Nội dung phụ đề", "Subtitle text")}
              value={s.text}
              onChange={(e) =>
                edit((p) => {
                  p.subtitles.find((x) => x.id === s.id)!.text = e.target.value;
                })
              }
            />
            <button
              title={t("Xóa phụ đề", "Delete subtitle")}
              onClick={() =>
                edit((p) => {
                  p.subtitles = p.subtitles.filter((x) => x.id !== s.id);
                })
              }
            >
              <X size={13} />
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

export function ExportWorkspace({ run }: { run: Runner }) {
  const p = useProject(),
    t = useT(),
    edit = useStudio((s) => s.edit),
    [upscale, setUpscale] = useState(false);
  return (
    <div className="page">
      <div className="page-title">
        <div>
          <span className="eyebrow">
            {t("ĐƯA CÂU CHUYỆN RA THẾ GIỚI", "TAKE YOUR STORY FURTHER")}
          </span>
          <h1>{t("Xuất phim & dự án", "Export film & project")}</h1>
          <p>
            {t(
              "Các định dạng mở giúp bạn tiếp tục dựng ở bất kỳ đâu.",
              "Open formats let you keep editing anywhere.",
            )}
          </p>
        </div>
      </div>
      <div className="export-grid">
        {[
          [
            "zip",
            t("Gói dự án di động", "Portable project"),
            t(
              "Media, timeline, phụ đề, Excel và hướng dẫn dựng tiếp.",
              "Media, timeline, subtitles, Excel and editing instructions.",
            ),
          ],
          [
            "xlsx",
            t("Storyboard Excel", "Excel storyboard"),
            t(
              "12 cột tương thích mẫu nhập tiếng Việt.",
              "12 columns matching the Vietnamese import format.",
            ),
          ],
          [
            "csv",
            t("Danh sách phân cảnh", "Shot list"),
            t(
              "Timing, camera, mô hình và prompt.",
              "Timing, camera, models and prompts.",
            ),
          ],
          [
            "json",
            t("Dữ liệu dự án", "Project data"),
            t(
              "Metadata có kiểm tra schema; dùng ZIP để kèm media.",
              "Schema-validated metadata; use ZIP to include media.",
            ),
          ],
          [
            "srt",
            t("Phụ đề tiếng Việt", "Vietnamese subtitles"),
            "SRT · UTF-8",
          ],
          ["vtt", "WebVTT", "Web captions · UTF-8"],
          ["markdown", t("Sổ prompt", "Prompt notebook"), "Markdown"],
        ].map(([key, title, description]) => (
          <article key={key} className="export-card">
            <div className="export-icon">
              <Download size={22} />
            </div>
            <h3>{title}</h3>
            <p>{description}</p>
            <Button
              onClick={() =>
                run(() =>
                  download(
                    `/projects/${p.id}/export/${key}`,
                    `firefly-${key}.${key === "markdown" ? "md" : key}`,
                  ),
                )
              }
            >
              {t("Xuất tệp", "Export file")}
              <ArrowRight size={14} />
            </Button>
          </article>
        ))}
      </div>
      <section className="surface">
        <h2>{t("Dựng MP4 cục bộ", "Render MP4 locally")}</h2>
        <p className="muted">
          {t(
            "V1 nối tiếp · H.264 + AAC · Trộn âm thanh. Không nhúng phụ đề. Dùng ZIP để giữ nguồn và dựng nhiều lớp hình.",
            "Sequential V1 · H.264 + AAC · Audio mixing. Subtitles are not burned in. Use ZIP to preserve source media and layered video.",
          )}
        </p>
        <div className="form-row">
          <Field label={t("Độ phân giải", "Resolution")}>
            <select
              value={p.resolution}
              onChange={(e) =>
                edit((p) => {
                  p.resolution = e.target.value;
                })
              }
            >
              {["720p", "1080p", "1440p", "4K"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </Field>
          <Field label="FPS">
            <select
              value={p.fps}
              onChange={(e) =>
                edit((p) => {
                  p.fps = +e.target.value;
                })
              }
            >
              {[24, 25, 30, 60].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </Field>
        </div>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={upscale}
            onChange={(e) => setUpscale(e.target.checked)}
          />
          {t(
            "Cho phép phóng to nếu nguồn nhỏ hơn đầu ra",
            "Allow upscaling when source resolution is smaller",
          )}
        </label>
        <Button
          variant="default"
          disabled={!p.timeline.length}
          onClick={() =>
            run(async () => {
              await api(
                `/projects/${p.id}/render?allow_upscale=${upscale}`,
                jsonBody({}),
              );
            })
          }
        >
          <Film size={15} />
          {t(
            "Dựng MP4 · xem kết quả ở Hàng đợi",
            "Render MP4 · result in Queue",
          )}
        </Button>
      </section>
      <div className="notice">
        {t(
          "Chưa xác minh xuất dự án CapCut gốc. Gói ZIP cung cấp media có thứ tự và hướng dẫn nhập thủ công.",
          "Native CapCut project export has not been verified. The ZIP includes ordered media and manual import instructions.",
        )}
      </div>
    </div>
  );
}

export function Settings({
  models,
  run,
  refresh,
}: {
  models: Model[];
  run: Runner;
  refresh: () => Promise<any>;
}) {
  const p = useProject(),
    edit = useStudio((s) => s.edit),
    t = useT(),
    [selected, setSelected] = useState(""),
    [draft, setDraft] = useState<Model | null>(null),
    [code, setCode] = useState("");
  const extensionStatus = useQuery<{ paired: boolean; online: boolean }>({
    queryKey: ["extension-connection"],
    queryFn: () => api("/extension/connection"),
    refetchInterval: 4000,
  });
  const active = models.find((m) => m.id === selected) || models[0];
  useEffect(() => {
    setDraft(active ? structuredClone(active) : null);
  }, [active]);
  const { data: location, refetch: refreshFolder } = useQuery<{
    directory: string | null;
  }>({
    queryKey: ["media-folder", p.id],
    queryFn: () => api(`/projects/${p.id}/media-folder`),
  });
  const [versions, setVersions] = useState<any[]>([]);
  return (
    <div className="page">
      <div className="page-title">
        <div>
          <span className="eyebrow">
            {t("CẤU HÌNH MINH BẠCH", "TRANSPARENT CONFIGURATION")}
          </span>
          <h1>{t("Cài đặt studio", "Studio settings")}</h1>
          <p>
            {t(
              "Không giả định quyền sử dụng, giá hoặc API của bất kỳ mô hình nào.",
              "No model entitlement, price or API is assumed.",
            )}
          </p>
        </div>
      </div>
      <section className="surface">
        <h2>{t("Ngân sách dự án", "Project budget")}</h2>
        <div className="form-row">
          <Field label={t("Ngân sách credit", "Credit budget")}>
            <input
              type="number"
              min="0"
              value={p.budget}
              onChange={(e) =>
                edit((p) => {
                  p.budget = +e.target.value;
                })
              }
            />
          </Field>
          <Field label={t("Dự phòng (%)", "Reserve (%)")}>
            <input
              type="number"
              min="0"
              max="100"
              value={p.reserve_percent}
              onChange={(e) =>
                edit((p) => {
                  p.reserve_percent = +e.target.value;
                })
              }
            />
          </Field>
          <Field label={t("Tỉ lệ khung hình", "Aspect ratio")}>
            <select
              value={p.aspect_ratio}
              onChange={(e) =>
                edit((p) => {
                  p.aspect_ratio = e.target.value;
                })
              }
            >
              {["16:9", "9:16", "1:1"].map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </Field>
        </div>
      </section>
      <section className="surface">
        <h2>{t("Thư mục media dự án", "Project media folder")}</h2>
        <p>
          {t(
            "Media nhập từ lần sau sẽ được lưu trong thư mục con mới trên ổ đĩa bạn chọn.",
            "Future imports will be stored in a new subfolder on the drive you select.",
          )}
        </p>
        <Button
          onClick={() =>
            run(async () => {
              const r = await api(
                `/projects/${p.id}/media-folder`,
                jsonBody({}),
              );
              if (r.directory) await refreshFolder();
            })
          }
        >
          {t("Chọn thư mục trên máy", "Choose local folder")}
        </Button>
        {location?.directory && <p>{location.directory}</p>}
      </section>
      <PromptBlocks models={models} />
      <CreditReport />
      <section className="surface">
        <h2>{t("Danh mục mô hình", "Model registry")}</h2>
        <div className="notice">
          {t(
            "Tên mô hình từ yêu cầu dự án là mục cấu hình chưa xác minh. Hãy kiểm tra trực tiếp tài khoản Firefly trước khi xác nhận.",
            "Requested model names are unverified configuration entries. Check your Firefly account before confirming.",
          )}
        </div>
        <Field label={t("Mô hình", "Model")}>
          <select
            value={active?.id || ""}
            onChange={(e) => setSelected(e.target.value)}
          >
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </Field>
        {draft && (
          <>
            <Field
              label={t(
                "Điểm chất lượng do bạn đánh giá (1–5)",
                "Your quality rating (1–5)",
              )}
            >
              <select
                value={draft.quality_rank ?? 3}
                onChange={(e) =>
                  setDraft({ ...draft, quality_rank: +e.target.value })
                }
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </Field>
            <Field label={t("Tên hiển thị", "Display name")}>
              <input
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              />
            </Field>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={draft.available}
                onChange={(e) =>
                  setDraft({ ...draft, available: e.target.checked })
                }
              />
              {t(
                "Tôi đã xác nhận mô hình có trong tài khoản",
                "I confirmed this model is available in my account",
              )}
            </label>
            <div className="form-row">
              <Field label={t("Cách tính giá", "Price unit")}>
                <select
                  value={draft.price_unit}
                  onChange={(e) =>
                    setDraft({ ...draft, price_unit: e.target.value })
                  }
                >
                  {[
                    "unknown",
                    "per_image",
                    "per_generation",
                    "per_second",
                    "unlimited",
                  ].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </Field>
              <Field label={t("Credit / đơn vị", "Credits / unit")}>
                <input
                  type="number"
                  min="0"
                  placeholder="?"
                  value={draft.price ?? ""}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      price: e.target.value === "" ? null : +e.target.value,
                    })
                  }
                />
              </Field>
              <Field label={t("Ngày hết ưu đãi", "Promotion expiration")}>
                <input
                  type="date"
                  value={draft.promotion_expires || ""}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      promotion_expires: e.target.value || null,
                    })
                  }
                />
              </Field>
            </div>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={draft.unlimited_confirmed}
                onChange={(e) =>
                  setDraft({ ...draft, unlimited_confirmed: e.target.checked })
                }
              />
              {t(
                "Đã xác nhận ưu đãi không giới hạn cho mô hình này",
                "Unlimited promotion has been confirmed for this model",
              )}
            </label>
            <div className="form-row">
              <Field
                label={t(
                  "Độ phân giải (dấu phẩy)",
                  "Resolutions (comma-separated)",
                )}
              >
                <input
                  value={draft.resolutions.join(",")}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      resolutions: e.target.value
                        .split(",")
                        .map((s) => s.trim()),
                    })
                  }
                />
              </Field>
              <Field
                label={t("Số ảnh tham chiếu tối đa", "Maximum references")}
              >
                <input
                  type="number"
                  min="0"
                  value={draft.max_references}
                  onChange={(e) =>
                    setDraft({ ...draft, max_references: +e.target.value })
                  }
                />
              </Field>
            </div>
            <div className="form-row">
              <Field label={t("Tỉ lệ hỗ trợ", "Supported aspect ratios")}>
                <input
                  value={draft.aspect_ratios.join(",")}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      aspect_ratios: e.target.value
                        .split(",")
                        .map((v) => v.trim()),
                    })
                  }
                />
              </Field>
              {draft.kind === "video" && (
                <Field
                  label={t(
                    "Thời lượng hỗ trợ (giây, cách bằng dấu phẩy)",
                    "Supported durations (seconds, comma-separated)",
                  )}
                >
                  <input
                    key={draft.id}
                    defaultValue={draft.durations.join(",")}
                    onBlur={(e) =>
                      setDraft({
                        ...draft,
                        durations: e.target.value
                          .split(",")
                          .map(Number)
                          .filter((v) => Number.isInteger(v) && v > 0),
                      })
                    }
                  />
                </Field>
              )}
            </div>
            {(["first_frame", "last_frame", "seed"] as const).map((key, i) => (
              <label className="checkbox-label" key={key}>
                <input
                  type="checkbox"
                  checked={draft[key]}
                  onChange={(e) =>
                    setDraft({ ...draft, [key]: e.target.checked })
                  }
                />
                {
                  [
                    t("Hỗ trợ khung đầu", "Supports first frame"),
                    t("Hỗ trợ khung cuối", "Supports last frame"),
                    t("Hỗ trợ seed", "Supports seed"),
                  ][i]
                }
              </label>
            ))}
            <Button
              variant="default"
              onClick={() =>
                run(async () => {
                  await api("/models", {
                    method: "PUT",
                    body: JSON.stringify(
                      models.map((m) =>
                        m.id === draft.id
                          ? {
                              ...draft,
                              last_verified: new Date()
                                .toISOString()
                                .slice(0, 10),
                            }
                          : m,
                      ),
                    ),
                  });
                  await refresh();
                })
              }
            >
              <Check size={14} />
              {t("Lưu cấu hình mô hình", "Save model configuration")}
            </Button>
          </>
        )}
      </section>
      <section className="surface">
        <h2>{t("Ghép đôi Chrome Extension", "Chrome extension pairing")}</h2>
        <p role="status">
          {extensionStatus.isError
            ? t("Studio mất kết nối", "Studio offline")
            : extensionStatus.data?.online
              ? t("Tiện ích đã kết nối", "Extension connected")
              : extensionStatus.data?.paired
                ? t(
                    "Đã ghép đôi · mở bảng tiện ích",
                    "Paired · open extension panel",
                  )
                : t("Chưa ghép đôi tiện ích", "Extension unpaired")}
        </p>
        <p className="muted">
          {t(
            "Mã dùng một lần, hết hạn sau 120 giây. Mở bảng tiện ích để nhận lượt gửi và cấp quyền điền biểu mẫu Firefly.",
            "One-time code, expires in 120 seconds. Open the extension panel to receive handoffs and grant Firefly form access.",
          )}
        </p>
        <div className="actions">
          <Button
            onClick={() =>
              run(async () =>
                setCode(
                  (await api("/extension/pairing-code", jsonBody({}))).code,
                ),
              )
            }
          >
            {t("Tạo mã ghép đôi", "Create pairing code")}
          </Button>
          <Button
            onClick={() =>
              run(async () => {
                await api("/extension/pair", { method: "DELETE" });
                setCode("");
              })
            }
          >
            {t("Thu hồi kết nối", "Revoke connection")}
          </Button>
          {code && <code className="pair-code">{code}</code>}
        </div>
      </section>
      <section className="surface">
        <h2>{t("Lịch sử phiên bản", "Version history")}</h2>
        <Button
          onClick={() =>
            run(async () =>
              setVersions(await api(`/projects/${p.id}/versions`)),
            )
          }
        >
          <RefreshCw size={14} />
          {t("Tải lịch sử", "Load history")}
        </Button>
        {versions.map((v) => (
          <div className="version-row" key={v.id}>
            <span>
              v{v.revision} · {new Date(v.created_at).toLocaleString()}
            </span>
            <Button
              onClick={() => {
                if (
                  confirm(
                    t(
                      "Khôi phục phiên bản này? Phiên bản hiện tại sẽ được lưu trong lịch sử.",
                      "Restore this version? The current version will be kept in history.",
                    ),
                  )
                )
                  void run(async () =>
                    useStudio
                      .getState()
                      .hydrate(
                        await api(
                          `/projects/${p.id}/versions/${v.id}/restore`,
                          jsonBody({}),
                        ),
                      ),
                  );
              }}
            >
              {t("Khôi phục", "Restore")}
            </Button>
          </div>
        ))}
      </section>
    </div>
  );
}
