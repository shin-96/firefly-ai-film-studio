import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  ArrowDownToLine,
  AudioLines,
  BookOpen,
  Box,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Clapperboard,
  Clock,
  Command,
  Copy,
  ExternalLink,
  Film,
  Folder,
  FolderOpen,
  Grid2X2,
  Image,
  Layers,
  ListVideo,
  LoaderCircle,
  Maximize2,
  Menu,
  Minimize2,
  Moon,
  MoreHorizontal,
  Network,
  PanelRightClose,
  PanelRightOpen,
  Play,
  Plus,
  Redo2,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Sun,
  Table2,
  Undo2,
  Upload,
  Users,
  Video,
  X,
  Zap,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { api, jsonBody } from "./api";
import { useStudio, useT } from "./store";
import { useAutosave } from "./useAutosave";
import type { Cost, Model, ProjectState, Shot, Task } from "./types";
import { Button, Empty, Field, Modal } from "./components/ui";
import {
  Storyboard,
  ShotTimeline,
  newShot,
  statusLabels,
} from "./components/Storyboard";
import { FireflySend } from "./components/FireflySend";
import { Inspector } from "./components/Inspector";
import {
  BibleManager,
  Director,
  ExportWorkspace,
  Inspection,
  Library,
  Projects,
  Queue,
  Settings,
  Subtitles,
  Timeline,
} from "./components/Workspaces";
import { ModelPlanner } from "./components/ModelPlanner";
import { ShotArt } from "./components/ShotArt";

const navigation: [string, string, string, LucideIcon][] = [
  ["overview", "Tổng quan", "Overview", Activity],
  ["projects", "Dự án", "Projects", Folder],
  ["script", "Kịch bản", "Script", BookOpen],
  ["characters", "Nhân vật", "Characters", Users],
  ["environments", "Bối cảnh", "Environments", Layers],
  ["props", "Đạo cụ", "Props", Box],
  ["storyboard", "Phân cảnh", "Storyboard", Clapperboard],
  ["director", "AI Director", "AI Director", Sparkles],
  ["images", "Tạo ảnh", "Image generation", Image],
  ["videos", "Tạo video", "Video generation", Video],
  ["queue", "Hàng đợi", "Queue", ListVideo],
  ["library", "Thư viện", "Library", FolderOpen],
  ["quality", "Kiểm tra chất lượng", "Quality control", ShieldCheck],
  ["editing", "Dựng phim", "Editing", Film],
  ["audio", "Âm thanh", "Audio", AudioLines],
  ["export", "Xuất phim", "Export", ArrowDownToLine],
  ["settings", "Cài đặt", "Settings", Settings2],
];
function durationLabel(value: number) {
  return `${Math.floor(value / 60)
    .toString()
    .padStart(2, "0")}:${Math.floor(value % 60)
    .toString()
    .padStart(2, "0")}`;
}

export default function App() {
  const client = useQueryClient(),
    t = useT(),
    p = useStudio((s) => s.project),
    revision = useStudio((s) => s.revision),
    dirty = useStudio((s) => s.dirty),
    hydrate = useStudio((s) => s.hydrate),
    edit = useStudio((s) => s.edit),
    selected = useStudio((s) => s.selected),
    select = useStudio((s) => s.select),
    theme = useStudio((s) => s.theme),
    language = useStudio((s) => s.language);
  const [projectId, setProjectId] = useState(
      localStorage.getItem("projectId") || "two-cats",
    ),
    [workspace, setWorkspace] = useState("storyboard"),
    [view, setView] = useState("grid"),
    [search, setSearch] = useState(""),
    [status, setStatus] = useState(""),
    [scene, setScene] = useState(""),
    [showInspector, setShowInspector] = useState(true),
    [detailsDialog, setDetailsDialog] = useState(false),
    [showTimeline, setShowTimeline] = useState(false),
    [boardFocus, setBoardFocus] = useState(false),
    [busy, setBusy] = useState(false),
    [toast, setToast] = useState<{ text: string; error: boolean } | null>(null),
    [importMode, setImportMode] = useState("sheet"),
    [preview, setPreview] = useState<any>(null),
    [mapping, setMapping] = useState<Record<string, string>>({}),
    [sidebar, setSidebar] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null),
    importFile = useRef<File | null>(null);
  const onError = useCallback(
    (error: unknown) =>
      setToast({
        text: error instanceof Error ? error.message : String(error),
        error: true,
      }),
    [],
  );
  const { flush, saving } = useAutosave(onError);
  const {
    data: state,
    error: loadError,
    isLoading,
  } = useQuery<ProjectState>({
    queryKey: ["project", projectId],
    queryFn: () => api(`/projects/${projectId}`),
  });
  useEffect(() => {
    if (state && useStudio.getState().project?.id !== state.project.id)
      hydrate(state);
  }, [state, hydrate]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.lang = language;
  }, [theme, language]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toast.error ? 12000 : 3500);
    return () => clearTimeout(timer);
  }, [toast]);
  const { data: models = [], refetch: refreshModels } = useQuery<Model[]>({
    queryKey: ["models"],
    queryFn: () => api("/models"),
  });
  const { data: cameras = { shots: [], movements: [], lenses: [] } } =
    useQuery<{ shots: string[]; movements: string[]; lenses: number[] }>({
      queryKey: ["cameras"],
      queryFn: () => api("/cameras"),
    });
  const { data: tasks = [], refetch: refreshTasks } = useQuery<Task[]>({
    queryKey: ["tasks", projectId],
    queryFn: () => api(`/tasks?project_id=${projectId}`),
    refetchInterval: 4000,
  });
  const { data: cost } = useQuery<Cost>({
    queryKey: ["cost", projectId, revision],
    queryFn: () => api(`/projects/${projectId}/cost`),
    enabled: !!p,
  });
  const run = useCallback(
    async (work: () => Promise<any>) => {
      setBusy(true);
      try {
        await flush();
        await work();
        await Promise.all([
          client.invalidateQueries({ queryKey: ["projects"] }),
          client.invalidateQueries({ queryKey: ["tasks"] }),
          client.invalidateQueries({ queryKey: ["cost"] }),
        ]);
        setToast({
          text:
            useStudio.getState().language === "vi"
              ? "Đã hoàn tất thao tác."
              : "Action completed.",
          error: false,
        });
      } catch (error) {
        onError(error);
      } finally {
        setBusy(false);
      }
    },
    [flush, client, onError],
  );
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void run(flush);
      }
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "z" &&
        !(
          e.target instanceof HTMLInputElement ||
          e.target instanceof HTMLTextAreaElement
        )
      ) {
        e.preventDefault();
        if (e.shiftKey) useStudio.getState().redo();
        else useStudio.getState().undo();
      }
      if (e.key === "Escape" && !document.querySelector('[role="dialog"]')) {
        setPreview(null);
        setSidebar(false);
        setBoardFocus(false);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [flush, run]);
  const chooseProject = (id: string) =>
    void run(async () => {
      localStorage.setItem("projectId", id);
      const result = await api<ProjectState>(`/projects/${id}`);
      hydrate(result);
      setProjectId(id);
      setWorkspace("storyboard");
      select(result.project.shots[0]?.id || "");
    });
  const chooseFile = (mode: string) => {
    setImportMode(mode);
    const input = fileInput.current;
    if (input) {
      input.accept =
        mode === "sheet"
          ? ".xlsx,.csv"
          : mode === "project"
            ? ".json,.zip"
            : ".png,.jpg,.jpeg,.webp,.mp4,.mov,.mkv,.webm,.wav,.mp3,.m4a,.ogg";
      input.multiple = mode === "media";
      input.click();
    }
  };
  const importMedia = () => chooseFile("media");
  const importFiles = (files: FileList | File[]) =>
    void run(async () => {
      for (const file of Array.from(files)) {
        const f = new FormData();
        f.append("file", file);
        if (importMode === "sheet") {
          importFile.current = file;
          const result = await api("/import/spreadsheet", {
            method: "POST",
            body: f,
          });
          setPreview(result);
          setMapping(result.mapping);
          return;
        }
        if (importMode === "project") {
          const result = await api<ProjectState>("/projects/import", {
            method: "POST",
            body: f,
          });
          hydrate(result);
          setProjectId(result.project.id);
          localStorage.setItem("projectId", result.project.id);
          setWorkspace("storyboard");
          return;
        }
        const current = useStudio.getState();
        if (!current.project) return;
        if (current.project.shots.some((s) => s.id === current.selected))
          f.append("shot_id", current.selected);
        f.append("category", workspace === "audio" ? "audio" : "generated");
        const result = await api<ProjectState>(
          `/projects/${current.project.id}/assets`,
          { method: "POST", body: f },
        );
        hydrate(result);
      }
    });
  const shot = p?.shots.find((s) => s.id === selected) || p?.shots[0];
  const navigate = (key: string) => {
    setWorkspace(key);
    setSidebar(false);
  };
  const total = p?.shots.reduce((n, s) => n + s.duration, 0) || 0;
  const active = tasks.filter(
    (t) => !["completed", "failed", "cancelled"].includes(t.status),
  ).length;

  const isBoard = workspace === "storyboard",
    hasInspector =
      ["storyboard", "images", "videos"].includes(workspace) && showInspector;
  if ((isLoading || !p) && !loadError)
    return (
      <div className="startup">
        <div className="brand-mark">
          <Sparkles size={28} />
        </div>
        <h2>Firefly Film Studio</h2>
        <p>
          {t(
            "Đang mở không gian sáng tạo…",
            "Opening your creative workspace…",
          )}
        </p>
        <LoaderCircle className="spin" size={20} />
      </div>
    );
  if (loadError || !p)
    return (
      <div className="startup">
        <Empty
          title={t("Chưa kết nối được studio", "Studio connection unavailable")}
          description={String(loadError || "Run start.ps1")}
        >
          <p>
            {t(
              "Chạy start.ps1 tại thư mục dự án rồi thử lại.",
              "Run start.ps1 in the project folder, then retry.",
            )}
          </p>
          <Button
            onClick={() => {
              localStorage.removeItem("projectId");
              window.location.reload();
            }}
          >
            <RefreshIcon />
            {t("Thử lại", "Retry")}
          </Button>
        </Empty>
      </div>
    );
  return (
    <div
      className={`studio-shell ${isBoard && boardFocus ? "board-focus" : ""}`}
      aria-busy={busy}
    >
      <aside className={`sidebar ${sidebar ? "open" : ""}`}>
        <div className="brand">
          <div className="brand-mark">
            <Sparkles size={21} />
          </div>
          <div>
            <strong>
              firefly<span>studio</span>
            </strong>
            <small>AI FILM WORKSPACE</small>
          </div>
        </div>
        <button
          className="workspace-switcher"
          onClick={() => navigate("projects")}
        >
          <span className="workspace-avatar">F</span>
          <span>
            <strong>{t("Studio cá nhân", "Personal studio")}</strong>
            <small>{t("Không gian cục bộ", "Local workspace")}</small>
          </span>
          <ChevronDown size={14} />
        </button>
        <div className="nav-section-label">{t("SẢN XUẤT", "PRODUCTION")}</div>
        <nav>
          {navigation.map(([key, vi, en, Icon], index) => (
            <div key={key}>
              {[7, 12, 16].includes(index) && <div className="nav-divider" />}
              <button
                className={`nav-item ${workspace === key ? "active" : ""}`}
                onClick={() => navigate(key)}
              >
                <Icon size={16} />
                <span>{t(vi, en)}</span>
                {key === "storyboard" && <small>{p.shots.length}</small>}
                {key === "queue" && active > 0 && (
                  <small className="queue-count">{active}</small>
                )}
                {key === "director" && <span className="ai-tag">AI</span>}
              </button>
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="local-indicator">
            <span />
            {t("Lưu trên thiết bị", "Stored on device")}
            <ShieldCheck size={13} />
          </div>
          <div className="profile">
            <div className="profile-avatar">ME</div>
            <div>
              <strong>{t("Nhà làm phim", "Filmmaker")}</strong>
              <small>
                {t("Một câu chuyện mới mỗi ngày", "A new story every day")}
              </small>
            </div>
            <button
              aria-label={t("Cài đặt tài khoản", "Studio settings")}
              onClick={() => navigate("settings")}
            >
              <MoreHorizontal size={18} />
            </button>
          </div>
        </div>
      </aside>
      <div className="studio-main">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="mobile-menu"
              onClick={() => setSidebar(!sidebar)}
              aria-label="Menu"
            >
              <Menu size={18} />
            </button>
            <button onClick={() => navigate("projects")}>
              <Folder size={14} />
              {t("Dự án", "Projects")}
            </button>
            <ChevronRight size={13} />
            <span>{p.name}</span>
            <span className="project-badge">
              {t("PHIM NGẮN", "SHORT FILM")}
            </span>
          </div>
          <div className="topbar-actions">
            <span className={`save-state ${dirty ? "dirty" : ""}`}>
              {saving ? (
                <LoaderCircle size={12} className="spin" />
              ) : (
                <CheckCheck size={13} />
              )}
              <span>
                {saving
                  ? t("Đang lưu…", "Saving…")
                  : dirty
                    ? t("Chưa lưu", "Unsaved")
                    : t("Đã lưu cục bộ", "Saved locally")}
              </span>
            </span>
            <button
              aria-label={t("Hoàn tác", "Undo")}
              title="Ctrl+Z"
              onClick={() => useStudio.getState().undo()}
              disabled={!useStudio.getState().history.length}
            >
              <Undo2 size={15} />
            </button>
            <button
              aria-label={t("Làm lại", "Redo")}
              title="Ctrl+Shift+Z"
              onClick={() => useStudio.getState().redo()}
              disabled={!useStudio.getState().future.length}
            >
              <Redo2 size={15} />
            </button>
            <div className="topbar-separator" />
            <button
              aria-label={t(
                "Đổi giao diện sáng tối",
                "Toggle light or dark mode",
              )}
              onClick={() =>
                useStudio
                  .getState()
                  .setTheme(theme === "dark" ? "light" : "dark")
              }
            >
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <button
              className="language"
              onClick={() =>
                useStudio
                  .getState()
                  .setLanguage(language === "vi" ? "en" : "vi")
              }
            >
              {language.toUpperCase()}
            </button>
            <Button variant="default" onClick={() => navigate("export")}>
              <ArrowDownToLine size={14} />
              {t("Xuất dự án", "Export project")}
            </Button>
          </div>
        </header>
        <div className="workspace-body">
          <main
            className={`center-panel ${isBoard ? "storyboard-panel" : ""}`}
            aria-label={
              isBoard ? t("Vùng phân cảnh", "Storyboard workspace") : undefined
            }
            tabIndex={isBoard ? 0 : undefined}
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes("Files")) e.preventDefault();
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (e.dataTransfer.files.length) {
                setImportMode("media");
                const files = Array.from(e.dataTransfer.files);
                void run(async () => {
                  for (const file of files) {
                    const f = new FormData();
                    f.append("file", file);
                    if (shot) f.append("shot_id", shot.id);
                    hydrate(
                      await api(`/projects/${p.id}/assets`, {
                        method: "POST",
                        body: f,
                      }),
                    );
                  }
                  setWorkspace("library");
                });
              }
            }}
          >
            {isBoard && (
              <>
                <div className="workspace-heading">
                  <div className="heading-kicker">
                    <span className="eyebrow">
                      {t("KHÔNG GIAN SẢN XUẤT", "PRODUCTION WORKSPACE")}
                    </span>
                    <span className="project-format">
                      {p.aspect_ratio} <i /> {p.resolution} <i /> {p.fps} FPS
                    </span>
                  </div>
                  <div className="workspace-title-row">
                    <div>
                      <h1>
                        {t(
                          "Từng khung hình, một câu chuyện.",
                          "Every frame, a story.",
                        )}
                      </h1>
                      <p>
                        {p.name}
                        <span className="heading-dot">·</span>
                        {t(
                          "Hài động vật · Điện ảnh chân thực",
                          "Animal comedy · Cinematic realism",
                        )}
                      </p>
                    </div>
                    <div className="actions">
                      <Button onClick={() => chooseFile("sheet")}>
                        <Upload size={14} />
                        {t("Nhập storyboard", "Import storyboard")}
                      </Button>
                      <Button
                        variant="default"
                        onClick={() =>
                          edit((p) => {
                            const s = newShot(p.shots.length);
                            p.shots.push(s);
                            select(s.id);
                          })
                        }
                      >
                        <Plus size={15} />
                        {t("Thêm phân cảnh", "Add shot")}
                      </Button>
                    </div>
                  </div>
                  <div className="project-progress">
                    <div className="progress-summary">
                      <span className="progress-icon">
                        <Clapperboard size={15} />
                      </span>
                      <strong>{p.shots.length}</strong>
                      <span>{t("phân cảnh", "shots")}</span>
                      <span className="summary-divider" />
                      <Clock size={14} />
                      <strong>{durationLabel(total)}</strong>
                      <span>{t("thời lượng", "duration")}</span>
                      <span className="summary-divider" />
                      <span className="green-dot" />
                      <strong>
                        {
                          p.shots.filter((s) =>
                            ["approved", "completed"].includes(s.status),
                          ).length
                        }
                      </strong>
                      <span>{t("đã duyệt", "approved")}</span>
                    </div>
                    <button
                      onClick={() => navigate("characters")}
                      className="characters-summary"
                    >
                      <span className="tiny-avatar map">M</span>
                      <span className="tiny-avatar van">V</span>
                      {p.characters.length} {t("nhân vật", "characters")}
                      <LockIcon />
                    </button>
                  </div>
                </div>
                <div className="board-toolbar">
                  <div className="view-tabs">
                    {[
                      ["grid", Grid2X2, t("Lưới", "Grid")],
                      ["table", Table2, t("Bảng", "Table")],
                      ["timeline", ListVideo, "Timeline"],
                      ["graph", Network, t("Sơ đồ", "Graph")],
                    ].map(([key, Icon, label]) => {
                      const I = Icon as LucideIcon;
                      return (
                        <button
                          key={key as string}
                          className={view === key ? "active" : ""}
                          onClick={() => setView(key as string)}
                        >
                          <I size={14} />
                          {label as string}
                        </button>
                      );
                    })}
                  </div>
                  <div className="toolbar-right">
                    <div className="board-search">
                      <Search size={14} />
                      <input
                        aria-label={t("Tìm phân cảnh", "Search shots")}
                        placeholder={t("Tìm phân cảnh…", "Search shots…")}
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                      />
                      <kbd>/</kbd>
                    </div>
                    <Button
                      className="board-focus-toggle"
                      variant={boardFocus ? "default" : "secondary"}
                      title={
                        boardFocus
                          ? t(
                              "Thu gọn phân cảnh (Esc)",
                              "Exit expanded storyboard (Esc)",
                            )
                          : t("Mở rộng phân cảnh", "Expand storyboard")
                      }
                      aria-label={
                        boardFocus
                          ? t("Thu gọn phân cảnh", "Exit expanded storyboard")
                          : t("Mở rộng phân cảnh", "Expand storyboard")
                      }
                      aria-pressed={boardFocus}
                      onClick={() => setBoardFocus(!boardFocus)}
                    >
                      {boardFocus ? (
                        <Minimize2 size={16} />
                      ) : (
                        <Maximize2 size={16} />
                      )}
                      <span>
                        {boardFocus
                          ? t("Thu gọn", "Collapse")
                          : t("Mở rộng", "Expand")}
                      </span>
                    </Button>
                    <button
                      className="inspector-toggle"
                      aria-label={t(
                        "Hiện hoặc ẩn chi tiết",
                        "Toggle inspector",
                      )}
                      onClick={() => setShowInspector(!showInspector)}
                    >
                      {showInspector ? (
                        <PanelRightClose size={17} />
                      ) : (
                        <PanelRightOpen size={17} />
                      )}
                    </button>
                  </div>
                </div>
                <div className="board-filters">
                  <div className="scene-tabs">
                    <button
                      className={!scene ? "active" : ""}
                      onClick={() => setScene("")}
                    >
                      {t("Tất cả cảnh", "All scenes")}{" "}
                      <span>{p.shots.length}</span>
                    </button>
                    {[...new Set(p.shots.map((s) => s.scene_id))].map(
                      (s, i) => (
                        <button
                          key={s}
                          className={scene === s ? "active" : ""}
                          onClick={() => setScene(s)}
                        >
                          {t("Cảnh", "Scene")} {String(i + 1).padStart(2, "0")}
                        </button>
                      ),
                    )}
                  </div>
                  <select
                    aria-label={t("Lọc trạng thái", "Filter status")}
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                  >
                    <option value="">
                      {t("Mọi trạng thái", "All statuses")}
                    </option>
                    {Object.entries(statusLabels).map(([k, v]) => (
                      <option key={k} value={k}>
                        {t(...v)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="board-scroll">
                  <Storyboard
                    onDetails={()=>{if(boardFocus||window.matchMedia("(max-width: 800px)").matches)setDetailsDialog(true);else setShowInspector(true);}}
                    key={p.id}
                    batch={{ run, cameras: cameras.shots, models }}
                    view={view}
                    search={search}
                    status={status}
                    scene={scene}
                  />
                  <div className="previs-disclaimer">
                    <Image size={13} />
                    {t(
                      "Hình minh họa phác thảo gốc. Nhập ảnh và video của bạn để duyệt kết quả sản xuất.",
                      "Original illustrated previs. Import your images and video to approve production results.",
                    )}
                  </div>
                </div>
              </>
            )}
            {workspace === "projects" && (
              <Projects onSelect={chooseProject} run={run} />
            )}
            {(["characters", "environments", "props"] as string[]).includes(
              workspace,
            ) && (
              <BibleManager
                kind={workspace as "characters" | "environments" | "props"}
                run={run}
              />
            )}
            {workspace === "director" && <Director run={run} />}
            {workspace === "queue" && (
              <Queue tasks={tasks} run={run} refresh={refreshTasks} />
            )}
            {workspace === "library" && (
              <Library run={run} importMedia={importMedia} />
            )}
            {workspace === "quality" && <Inspection run={run} />}
            {workspace === "editing" && <Timeline run={run} />}
            {workspace === "audio" && (
              <>
                <Library run={run} importMedia={importMedia} audioOnly />
                <div className="page supplemental">
                  <Subtitles run={run} />
                </div>
              </>
            )}
            {workspace === "export" && <ExportWorkspace run={run} />}
            {workspace === "settings" && (
              <Settings models={models} run={run} refresh={refreshModels} />
            )}
            {workspace === "script" && (
              <div className="page">
                <div className="page-title">
                  <div>
                    <span className="eyebrow">
                      {t("NƠI CÂU CHUYỆN BẮT ĐẦU", "WHERE THE STORY BEGINS")}
                    </span>
                    <h1>{t("Kịch bản", "Screenplay")}</h1>
                    <p>{p.name}</p>
                  </div>
                  <Button
                    variant="default"
                    onClick={() => navigate("director")}
                  >
                    <Sparkles size={15} />
                    AI Director
                  </Button>
                </div>
                <section className="surface">
                  <textarea
                    className="screenplay"
                    value={p.script}
                    onChange={(e) =>
                      edit((p) => {
                        p.script = e.target.value;
                      })
                    }
                  />
                </section>
              </div>
            )}
            {(workspace === "images" || workspace === "videos") && (
              <div className="page">
                <div className="page-title">
                  <div>
                    <span className="eyebrow">
                      {t(
                        "ADOBE FIREFLY · HỖ TRỢ THỦ CÔNG",
                        "ADOBE FIREFLY · MANUAL ASSIST",
                      )}
                    </span>
                    <h1>
                      {workspace === "images"
                        ? t("Từ ý tưởng đến hình ảnh", "From idea to image")
                        : t(
                            "Thổi chuyển động vào câu chuyện",
                            "Bring your story to life",
                          )}
                    </h1>
                    <p>
                      {t(
                        "Chuẩn bị cục bộ. Tạo bằng tài khoản Firefly của bạn.",
                        "Prepare locally. Generate with your own Firefly account.",
                      )}
                    </p>
                  </div>
                </div>
                {shot ? (
                  <>
                    <select
                      value={shot.id}
                      onChange={(e) => select(e.target.value)}
                    >
                      {p.shots.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.title}
                        </option>
                      ))}
                    </select>
                    <ModelPlanner
                      key={`${p.id}:${shot.id}:${workspace}`}
                      shot={shot}
                      models={models}
                      run={run}
                      kind={workspace === "images" ? "image" : "video"}
                    />
                    <div className="generation-preview">
                      <ShotArt index={p.shots.indexOf(shot)} />
                      <span>
                        {t(
                          "PHÁC THẢO GỐC · CHƯA PHẢI KẾT QUẢ TẠO",
                          "ORIGINAL PREVIS · NOT A GENERATED RESULT",
                        )}
                      </span>
                    </div>
                    <div className="generation-steps">
                      <span>
                        <b>1</b>
                        {t("Sao chép prompt", "Copy prompt")}
                      </span>
                      <ChevronRight size={15} />
                      <span>
                        <b>2</b>
                        {t("Tạo trên Firefly", "Generate on Firefly")}
                      </span>
                      <ChevronRight size={15} />
                      <span>
                        <b>3</b>
                        {t("Nhập & duyệt kết quả", "Import & review")}
                      </span>
                    </div>
                    <Field
                      label={t("Prompt có thể chỉnh sửa", "Editable prompt")}
                    >
                      <textarea
                        rows={10}
                        value={
                          workspace === "images"
                            ? shot.image_prompt
                            : shot.video_prompt
                        }
                        onChange={(e) =>
                          useStudio.getState().editShot(shot.id, {
                            [workspace === "images"
                              ? "image_prompt"
                              : "video_prompt"]: e.target.value,
                          })
                        }
                      />
                    </Field>
                    <div className="actions">
                      <Button
                        onClick={() =>
                          run(() =>
                            navigator.clipboard.writeText(
                              workspace === "images"
                                ? shot.image_prompt
                                : shot.video_prompt,
                            ),
                          )
                        }
                      >
                        <Copy size={14} />
                        {t("Sao chép prompt", "Copy prompt")}
                      </Button>
                      <a
                        className="button button-secondary"
                        href="https://firefly.adobe.com/"
                        target="_blank"
                        rel="noreferrer"
                      >
                        <ExternalLink size={14} />
                        {t("Mở Firefly", "Open Firefly")}
                      </a>
                      <Button
                        variant="default"
                        onClick={() =>
                          run(async () => {
                            await api(
                              `/projects/${p.id}/queue`,
                              jsonBody({
                                shot_ids: [shot.id],
                                kind:
                                  workspace === "images" ? "image" : "video",
                              }),
                            );
                            setWorkspace("queue");
                          })
                        }
                      >
                        <Plus size={14} />
                        {t("Thêm vào hàng đợi", "Add to queue")}
                      </Button>
                      <FireflySend projectId={p.id} shot={shot} kind={workspace==="images"?"image":"video"} run={run}/>
                      <Button onClick={importMedia}>
                        <Upload size={14} />
                        {t("Nhập kết quả", "Import result")}
                      </Button>
                    </div>
                    <div className="notice">
                      {t(
                        "Không truy cập cookie, không tự gửi yêu cầu Adobe. Cài đặt mô hình và ảnh tham chiếu được chọn thủ công trên Firefly.",
                        "No cookies are accessed and no Adobe requests are sent automatically. Choose model settings and reference images manually in Firefly.",
                      )}
                    </div>
                  </>
                ) : (
                  <Empty
                    title={t("Cần một phân cảnh", "A shot is needed")}
                    description={t(
                      "Tạo phân cảnh trong storyboard trước.",
                      "Create a storyboard shot first.",
                    )}
                  />
                )}
              </div>
            )}
            {workspace === "overview" && (
              <div className="page">
                <div className="overview-hero">
                  <div>
                    <span className="eyebrow">
                      {t(
                        "CHÀO MỪNG TRỞ LẠI STUDIO",
                        "WELCOME BACK TO THE STUDIO",
                      )}
                    </span>
                    <h1>{p.name}</h1>
                    <p>{p.description}</p>
                    <Button
                      variant="default"
                      onClick={() => navigate("storyboard")}
                    >
                      <Play size={14} />
                      {t("Tiếp tục câu chuyện", "Continue your story")}
                    </Button>
                  </div>
                  <ShotArt index={1} />
                </div>
                <div className="overview-metrics">
                  {[
                    [t("Phân cảnh", "Shots"), p.shots.length],
                    [t("Thời lượng", "Duration"), durationLabel(total)],
                    [
                      t("Đã duyệt", "Approved"),
                      p.shots.filter((s) =>
                        ["approved", "completed"].includes(s.status),
                      ).length,
                    ],
                    [t("Tài sản đã nhập", "Imported assets"), p.assets.length],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <span>{label}</span>
                      <strong>{value}</strong>
                    </div>
                  ))}
                </div>
                <div className="director-columns">
                  <section className="surface">
                    <h2>{t("Ngân sách minh bạch", "Transparent budget")}</h2>
                    <p>
                      {cost?.actual ?? 0} / {p.budget} credits
                    </p>
                    {cost && <p>{t("Ước tính phần đã biết (1 ảnh + 1 video mỗi phân cảnh)","Known estimate (1 image + 1 video per shot)")} · {cost.known_estimate} credits</p>}
                    <div className="budget-bar">
                      <i
                        style={{
                          width: `${Math.min(100, ((cost?.actual || 0) / Math.max(1, p.budget)) * 100)}%`,
                        }}
                      />
                    </div>
                    <p className="muted">
                      {cost?.unknown_shots ?? p.shots.length}{" "}
                      {t(
                        "phân cảnh chưa có giá xác nhận. Khoản dự phòng",
                        "shots have unconfirmed pricing. Reserve",
                      )}{" "}
                      {p.reserve_percent}%.
                    </p>
                    <Button onClick={() => navigate("settings")}>
                      {t(
                        "Cấu hình mô hình & giá",
                        "Configure models & pricing",
                      )}
                      <ChevronRight size={14} />
                    </Button>
                  </section>
                  <section className="surface">
                    <h2>{t("Công cụ sản xuất", "Production tools")}</h2>
                    <Button
                      onClick={() =>
                        run(async () =>
                          hydrate(
                            await api(
                              `/projects/${p.id}/compile`,
                              jsonBody({}),
                            ),
                          ),
                        )
                      }
                    >
                      <Sparkles size={14} />
                      {t("Biên dịch prompt toàn bộ", "Compile all prompts")}
                    </Button>
                    <Button
                      onClick={() =>
                        run(async () => {
                          const warnings = await api(
                            `/projects/${p.id}/continuity`,
                          );
                          setToast({
                            text: warnings.length
                              ? warnings
                                  .map((w: any) => `${w.shot_id}: ${w.message}`)
                                  .join("\n")
                              : t(
                                  "Không phát hiện thay đổi hướng hoặc ánh sáng trong cùng cảnh.",
                                  "No same-scene direction or lighting changes detected.",
                                ),
                            error: warnings.length > 0,
                          });
                        })
                      }
                    >
                      <ShieldCheck size={14} />
                      {t("Kiểm tra liên tục", "Check continuity")}
                    </Button>
                    <Button onClick={() => chooseFile("project")}>
                      <Upload size={14} />
                      {t(
                        "Khôi phục dự án JSON / ZIP",
                        "Restore JSON / ZIP project",
                      )}
                    </Button>
                  </section>
                </div>
              </div>
            )}
          </main>
          {detailsDialog && <Modal open={detailsDialog} onOpenChange={setDetailsDialog} title={t("Chỉnh sửa phân cảnh","Edit shot")}><div className="inspector-dialog"><Inspector generationKind="video" models={models} cameras={cameras} run={run} importMedia={importMedia}/></div></Modal>}
          {hasInspector && (
            <Inspector
              showTransfer={workspace !== "images" && workspace !== "videos"}
              generationKind={workspace === "images" ? "image" : "video"}
              models={models}
              cameras={cameras}
              run={run}
              importMedia={importMedia}
            />
          )}
        </div>
        {isBoard && (
          <section className={`bottom-panel ${showTimeline ? "expanded" : ""}`}>
            <div className="bottom-panel-heading">
              <div className="bottom-tabs">
                <button
                  className={showTimeline ? "active" : ""}
                  onClick={() => setShowTimeline(!showTimeline)}
                >
                  <ListVideo size={14} />
                  {t("Timeline phân cảnh", "Storyboard timeline")}
                </button>
                <button onClick={() => navigate("queue")}>
                  <LoaderCircle size={13} />
                  {t("Hàng đợi", "Queue")}
                  <span>{active}</span>
                </button>
              </div>
              <span className="timeline-timecode">
                {durationLabel(
                  p.shots
                    .slice(0, Math.max(0, p.shots.indexOf(shot!)))
                    .reduce((n, s) => n + s.duration, 0),
                )}
                <small> / {durationLabel(total)}</small>
              </span>
              <button
                aria-label={t("Thu gọn timeline", "Collapse timeline")}
                onClick={() => setShowTimeline(!showTimeline)}
              >
                <ChevronDown
                  size={15}
                  style={{ transform: showTimeline ? "" : "rotate(180deg)" }}
                />
              </button>
            </div>
            {showTimeline && <ShotTimeline project={p} />}
          </section>
        )}
        <footer className="statusbar">
          <span>
            <span className="green-dot" />
            {t("Cục bộ · Không có telemetry", "Local · No telemetry")}
          </span>
          <span>
            <Command size={11} /> Ctrl+S {t("lưu", "save")}
            <span className="statusbar-separator" /> v{revision}
          </span>
          <button onClick={() => navigate("settings")}>
            <Zap size={12} />
            {cost?.remaining?.toLocaleString() ??
              p.budget.toLocaleString()}{" "}
            credits{" "}
            <span className="muted">
              · {cost?.unknown_shots ?? p.shots.length}{" "}
              {t("chưa định giá", "unpriced")}
            </span>
          </button>
        </footer>
      </div>
      <input
        hidden
        ref={fileInput}
        type="file"
        multiple={importMode === "media"}
        accept={
          importMode === "sheet"
            ? ".xlsx,.csv"
            : importMode === "project"
              ? ".json,.zip"
              : ".png,.jpg,.jpeg,.webp,.mp4,.mov,.mkv,.webm,.wav,.mp3,.m4a,.ogg"
        }
        onChange={(e) => {
          if (e.target.files?.length) importFiles(Array.from(e.target.files));
          e.target.value = "";
        }}
      />
      <Modal
        open={!!preview}
        onOpenChange={(open) => !open && setPreview(null)}
        title={t("Xem trước storyboard", "Storyboard import preview")}
      >
        {preview && (
          <>
            <p>
              {preview.shots.length} {t("phân cảnh hợp lệ", "valid shots")} ·{" "}
              {preview.errors.length} {t("dòng lỗi", "row errors")}
            </p>
            <div className="mapping-grid">
              {preview.headers.map((h: string) => (
                <Field key={h} label={h}>
                  <select
                    value={mapping[h] || "ignore"}
                    onChange={(e) =>
                      setMapping({ ...mapping, [h]: e.target.value })
                    }
                  >
                    {[
                      "ignore",
                      "title",
                      "description",
                      "duration",
                      "camera",
                      "scene_id",
                      "model_id",
                      "image_model_id",
                      "image_prompt",
                      "video_prompt",
                      "speaker",
                      "dialogue",
                      "notes",
                      "start",
                      "end",
                    ].map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </Field>
              ))}
            </div>
            <Button
              onClick={() =>
                run(async () => {
                  const f = new FormData();
                  f.append("file", importFile.current!);
                  f.append("mapping", JSON.stringify(mapping));
                  setPreview(
                    await api("/import/spreadsheet", {
                      method: "POST",
                      body: f,
                    }),
                  );
                })
              }
            >
              <Check size={14} />
              {t("Áp dụng ánh xạ & kiểm tra lại", "Apply mapping & revalidate")}
            </Button>
            <div className="import-preview-list">
              {preview.shots.slice(0, 8).map((s: Shot, i: number) => (
                <div key={i}>
                  <span>{i + 1}</span>
                  <strong>{s.title}</strong>
                  <small>
                    {s.duration}s · {s.camera}
                  </small>
                </div>
              ))}
            </div>
            {preview.errors.length > 0 && (
              <pre className="error">
                {JSON.stringify(preview.errors, null, 2)}
              </pre>
            )}
            <div className="actions">
              <Button
                disabled={!preview.shots.length || !!preview.errors.length}
                variant="default"
                onClick={() => {
                  edit((p) => {
                    p.shots.push(
                      ...preview.shots.map((s: Shot, i: number) => ({
                        ...s,
                        id: crypto.randomUUID(),
                        order: p.shots.length + i,
                      })),
                    );
                  });
                  setPreview(null);
                }}
              >
                {t("Thêm vào storyboard", "Append to storyboard")}
              </Button>
              <Button
                disabled={!preview.shots.length || !!preview.errors.length}
                onClick={() => {
                  if (
                    confirm(
                      t(
                        "Thay thế storyboard? Media và phiên bản cũ được giữ nguyên.",
                        "Replace the storyboard? Media and previous revisions are retained.",
                      ),
                    )
                  ) {
                    edit((p) => {
                      p.shots = preview.shots.map((s: Shot, i: number) => ({
                        ...s,
                        id: crypto.randomUUID(),
                        order: i,
                      }));
                    });
                    setPreview(null);
                  }
                }}
              >
                {t("Thay thế storyboard", "Replace storyboard")}
              </Button>
            </div>
          </>
        )}
      </Modal>
      {toast && (
        <div
          role="status"
          className={`toast ${toast.error ? "toast-error" : ""}`}
        >
          <div>
            {toast.error ? <ShieldCheck size={17} /> : <Check size={17} />}
          </div>
          <p>{toast.text}</p>
          <button
            aria-label={t("Đóng thông báo", "Dismiss notification")}
            onClick={() => setToast(null)}
          >
            <X size={16} />
          </button>
        </div>
      )}
      {busy && (
        <div className="busy-indicator">
          <LoaderCircle className="spin" size={14} />
          {t("Đang xử lý…", "Working…")}
        </div>
      )}
    </div>
  );
}
function RefreshIcon() {
  return <LoaderCircle size={14} />;
}
function LockIcon() {
  return <ShieldCheck size={12} />;
}
