import { useState } from "react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Background, Controls, ReactFlow } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  GripVertical,
  Copy,
  Trash2,
  Plus,
  Check,
  Image,
  Film,
  ArrowUpRight,
  Scissors,
} from "lucide-react";
import { Button, Empty } from "./ui";
import { BatchEditor } from "./BatchEditor";
import type { Model } from "../types";
import type { Runner } from "./Workspaces";
import { ShotArt } from "./ShotArt";
import { AssetPreview } from "./MediaPreview";
import { useStudio, useT } from "../store";
import { useCameraLabel } from "../cameraLabels";
import type { Project, Shot } from "../types";

export const statusLabels: Record<string, [string, string]> = {
  draft: ["Bản nháp", "Draft"],
  prompt_ready: ["Prompt sẵn sàng", "Prompt ready"],
  waiting_for_image: ["Chờ tạo ảnh", "Waiting for image"],
  generating_image: ["Đang tạo ảnh", "Generating image"],
  image_review: ["Duyệt ảnh", "Image review"],
  image_approved: ["Ảnh đã duyệt", "Image approved"],
  waiting_for_video: ["Chờ tạo video", "Waiting for video"],
  generating_video: ["Đang tạo video", "Generating video"],
  video_review: ["Duyệt video", "Video review"],
  approved: ["Đã duyệt", "Approved"],
  rejected: ["Từ chối", "Rejected"],
  failed: ["Lỗi", "Failed"],
  completed: ["Hoàn tất", "Completed"],
};
export function Status({ status }: { status: string }) {
  const t = useT();
  const label = statusLabels[status] || [status, status];
  return (
    <span className={`status status-${status}`}>
      <i />
      {t(...label)}
    </span>
  );
}
export function newShot(index: number): Shot {
  return {
    id: crypto.randomUUID(),
    scene_id: "SC01",
    order: index,
    title: `Shot ${String(index + 1).padStart(3, "0")}`,
    description: "",
    duration: 3,
    character_ids: [],
    environment_id: null,
    prop_ids: [],
    action: "",
    starting_pose: "",
    ending_pose: "",
    emotion: "",
    dialogue: "",
    speaker: "",
    camera: "Medium Shot",
    movement: "Static",
    lens: 50,
    camera_height: "Cat eye level",
    focus: "Character eyes",
    lighting: "Warm afternoon sunlight",
    composition: "Rule of thirds",
    screen_direction: "left-to-right",
    image_prompt: "",
    video_prompt: "",
    model_id: "kling-2.5-turbo",
    image_model_id: "gemini-3.0-nano-banana-pro",
    resolution: "1080p",
    seed: null,
    reference_ids: [],
    first_frame_id: null,
    last_frame_id: null,
    asset_ids: [],
    status: "draft",
    notes: "",
    needs_review: false,
  };
}
function ShotCard({
  shot,
  index,
  onMenu,
  onDetails,
}: {
  shot: Shot;
  index: number;
  onMenu: (s: Shot) => void;
  onDetails?: () => void;
}) {
  const cameraLabel = useCameraLabel();
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: shot.id });
  const t = useT();
  const selected = useStudio((s) => s.selected),
    select = useStudio((s) => s.select);
  const project = useStudio((s) => s.project)!,
    asset = project.assets
      ?.filter(
        (a) =>
          shot.asset_ids.includes(a.id) &&
          ["image", "video"].includes(a.media_type),
      )
      .at(-1);
  return (
    <article
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.4 : 1,
      }}
      className={`shot-card ${selected === shot.id ? "selected" : ""}`}
      onClick={() => select(shot.id)}
      onContextMenu={(e) => {
        e.preventDefault();
        onMenu(shot);
      }}
    >
      <div className="shot-thumb">
        {asset ? (
          <AssetPreview asset={asset} projectId={project.id} compact />
        ) : (
          <ShotArt index={index} />
        )}
        <span className="shot-code">{String(index + 1).padStart(3, "0")}</span>
        <span className="shot-duration">{shot.duration.toFixed(1)}s</span>
        {!asset && (
          <span className="previs-tag">{t("PHÁC THẢO", "PREVIS")}</span>
        )}
        <button
          {...attributes}
          {...listeners}
          className="drag-handle"
          aria-label={t("Sắp xếp phân cảnh", "Reorder shot")}
          onClick={(e) => e.stopPropagation()}
        >
          <GripVertical size={16} />
        </button>
      </div>
      <div className="shot-card-body">
        <div className="shot-card-title">
          <h3>{shot.title}</h3>
          <button
            aria-label={t("Chi tiết phân cảnh", "Shot details")}
            onClick={(e) => {e.stopPropagation();select(shot.id);onDetails?.();}}
          >
            <ArrowUpRight size={14} />
          </button>
        </div>
        <p>
          {shot.description ||
            t("Thêm mô tả phân cảnh…", "Add a shot description…")}
        </p>
        <div className="shot-meta">
          <Status status={shot.status} />
          <span>
            {cameraLabel(shot.camera)} · {shot.lens}mm
          </span>
        </div>
      </div>
    </article>
  );
}
export function Storyboard({
  view,
  search,
  status,
  scene,
  batch,
  onDetails,
}: {
  view: string;
  search: string;
  status: string;
  scene: string;
  onDetails?: () => void;
  batch?: { run: Runner; cameras: string[]; models: Model[] };
}) {
  const cameraLabel = useCameraLabel();
  const p = useStudio((s) => s.project)!;
  const edit = useStudio((s) => s.edit),
    select = useStudio((s) => s.select),
    selected = useStudio((s) => s.selected);
  const t = useT();
  const [menu, setMenu] = useState<Shot | null>(null);
  const shots = p.shots.filter(
    (s) =>
      (!search ||
        `${s.title} ${s.description}`
          .toLowerCase()
          .includes(search.toLowerCase())) &&
      (!status || s.status === status) &&
      (!scene || s.scene_id === scene),
  );
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const add = () =>
    edit((p) => {
      const s = newShot(p.shots.length);
      p.shots.push(s);
      select(s.id);
    });
  const duplicate = (s: Shot) => {
    edit((p) => {
      const index = p.shots.findIndex((x) => x.id === s.id);
      p.shots.splice(index + 1, 0, {
        ...structuredClone(s),
        id: crypto.randomUUID(),
        title: `${s.title} · ${t("bản sao", "copy")}`,
        asset_ids: [],
        status: "draft",
      });
      p.shots.forEach((s, i) => (s.order = i));
    });
    setMenu(null);
  };
  const remove = (s: Shot) => {
    if (
      window.confirm(
        t(
          "Xóa phân cảnh này khỏi storyboard? Media gốc được giữ lại.",
          "Delete this shot from the storyboard? Original media is retained.",
        ),
      )
    ) {
      edit((p) => {
        p.shots = p.shots.filter((x) => x.id !== s.id);
        p.shots.forEach((shot,i)=>{shot.order=i;});
        for (const record of [...p.assets,...p.timeline]) if(record.shot_id===s.id)record.shot_id=null;
      });
      setMenu(null);
    }
  };
  if (!shots.length)
    return (
      <Empty
        title={t("Chưa có phân cảnh phù hợp", "No matching shots")}
        description={t(
          "Thêm phân cảnh hoặc đổi bộ lọc để tiếp tục.",
          "Add a shot or change the filters to continue.",
        )}
      >
        <Button onClick={add}>
          <Plus size={15} />
          {t("Thêm phân cảnh", "Add shot")}
        </Button>
      </Empty>
    );
  return (
    <>
      {batch && (
        <div className="scene-heading">
          <span>{scene || t("TOÀN BỘ CÂU CHUYỆN", "THE WHOLE STORY")}</span>
          <BatchEditor shots={shots} {...batch} />
        </div>
      )}
      {view === "grid" && (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={(e) => {
            if (!e.over || e.active.id === e.over.id) return;
            edit((p) => {
              const from = p.shots.findIndex((s) => s.id === e.active.id),
                to = p.shots.findIndex((s) => s.id === e.over!.id);
              const [item] = p.shots.splice(from, 1);
              p.shots.splice(to, 0, item);
              p.shots.forEach((s, i) => (s.order = i));
            });
          }}
        >
          <SortableContext
            items={shots.map((s) => s.id)}
            strategy={rectSortingStrategy}
          >
            <div className="storyboard-grid">
              {shots.map((s) => (
                <ShotCard
                  key={s.id}
                  shot={s}
                  index={p.shots.indexOf(s)}
                  onDetails={onDetails}
                  onMenu={setMenu}
                />
              ))}
              <button className="add-shot" onClick={add}>
                <Plus size={25} />
                <span>{t("Thêm phân cảnh", "Add shot")}</span>
                <small>
                  {t("Tiếp tục câu chuyện của bạn", "Continue your story")}
                </small>
              </button>
            </div>
          </SortableContext>
        </DndContext>
      )}
      {view === "table" && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {[
                  "#",
                  t("Phân cảnh", "Shot"),
                  t("Thời lượng", "Duration"),
                  t("Máy quay", "Camera"),
                  t("Lời thoại", "Dialogue"),
                  t("Trạng thái", "Status"),
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shots.map((s) => (
                <tr
                  key={s.id}
                  onClick={() => select(s.id)}
                  className={s.id === selected ? "active-row" : ""}
                >
                  <td>{p.shots.indexOf(s) + 1}</td>
                  <td>
                    <b>{s.title}</b>
                    <small>{s.description}</small>
                  </td>
                  <td>{s.duration}s</td>
                  <td>
                    {cameraLabel(s.camera)}
                    <small>{cameraLabel(s.movement)}</small>
                  </td>
                  <td>{s.dialogue || "—"}</td>
                  <td>
                    <Status status={s.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {view === "timeline" && <ShotTimeline project={p} large />}
      {view === "graph" && (
        <div className="graph">
          <ReactFlow
            colorMode="dark"
            nodes={shots.map((s, i) => ({
              id: s.id,
              position: { x: (i % 5) * 240, y: Math.floor(i / 5) * 150 },
              data: {
                label: `${p.shots.indexOf(s) + 1}. ${s.title}\n${s.duration}s · ${cameraLabel(s.camera)}`,
              },
              style: {
                background: s.id === selected ? "#3c2e5b" : "#1b1f26",
                color: "#e4e4ec",
                border: "1px solid #45414e",
                fontSize: 12,
              },
            }))}
            edges={shots.slice(1).map((s, i) => ({
              id: `e${s.id}`,
              source: shots[i].id,
              target: s.id,
            }))}
            onNodeClick={(_, n) => select(n.id)}
            fitView
          >
            <Background />
            <Controls />
          </ReactFlow>
        </div>
      )}
      {menu && (
        <div className="context-menu">
          <strong>{menu.title}</strong>
          <Button variant="ghost" onClick={() => duplicate(menu)}>
            <Copy size={14} />
            {t("Nhân đôi", "Duplicate")}
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              edit((p) => {
                const s = p.shots.find((x) => x.id === menu.id)!;
                const duration = s.duration / 2;
                s.duration = duration;
                p.shots.splice(p.shots.indexOf(s) + 1, 0, {
                  ...structuredClone(s),
                  id: crypto.randomUUID(),
                  title: `${s.title} · B`,
                  status: "draft",
                  asset_ids: [],
                });
                p.shots.forEach((s, i) => (s.order = i));
              });
              setMenu(null);
            }}
          >
            <Scissors size={14} />
            {t("Chia đôi", "Split in half")}
          </Button>
          <Button variant="danger" onClick={() => remove(menu)}>
            <Trash2 size={14} />
            {t("Xóa phân cảnh", "Delete shot")}
          </Button>
          <Button variant="ghost" onClick={() => setMenu(null)}>
            {t("Đóng", "Close")}
          </Button>
        </div>
      )}
    </>
  );
}
export function ShotTimeline({
  project,
  large = false,
}: {
  project: Project;
  large?: boolean;
}) {
  const select = useStudio((s) => s.select),
    selected = useStudio((s) => s.selected),
    t = useT();
  const total = project.shots.reduce((n, s) => n + s.duration, 0);
  return (
    <div className={`shot-timeline ${large ? "large" : ""}`}>
      <div className="timeline-ruler">
        <span>00:00</span>
        <span>{(total / 4).toFixed(0)}s</span>
        <span>{(total / 2).toFixed(0)}s</span>
        <span>{((total * 3) / 4).toFixed(0)}s</span>
        <span>{total.toFixed(0)}s</span>
      </div>
      <div className="timeline-track">
        <div className="track-label">
          <Film size={13} />
          <span>V1</span>
        </div>
        <div className="timeline-clips">
          {project.shots.map((s, i) => (
            <button
              key={s.id}
              title={`${s.title} · ${s.duration}s`}
              onClick={() => select(s.id)}
              style={{
                minWidth: large
                  ? Math.max(90, s.duration * 35)
                  : Math.max(40, s.duration * 14),
              }}
              className={s.id === selected ? "selected" : ""}
            >
              {large && <ShotArt index={i} />}
              <span>
                {String(i + 1).padStart(3, "0")}
                {large ? ` · ${s.title}` : ""}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="timeline-track audio">
        <div className="track-label">
          <Image size={13} />
          <span>A1</span>
        </div>
        <div className="audio-placeholder">
          {t(
            "Lời thoại được đồng bộ theo phân cảnh",
            "Dialogue timing follows the storyboard",
          )}
          <Check size={12} />
        </div>
      </div>
    </div>
  );
}
