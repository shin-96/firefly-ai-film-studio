import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, jsonBody } from "../api";
import { useStudio, useT } from "../store";
import { Button, Field, Modal } from "./ui";
import type { Task } from "../types";
import type { Runner } from "./Workspaces";

export function Handoffs({ tasks, run }: { tasks: Task[]; run: Runner }) {
  const p = useStudio((s) => s.project)!,
    t = useT(),
    [claimed, setClaimed] = useState(""),
    [open, setOpen] = useState(false);
  const [id, setId] = useState(""),
    [priority, setPriority] = useState(0),
    [deps, setDeps] = useState<string[]>([]);
  const [slots, setSlots] = useState(6),
    [rate, setRate] = useState(6);
  const { data: limits, refetch } = useQuery<{
    concurrency: number;
    per_minute: number;
  }>({ queryKey: ["handoff-limits"], queryFn: () => api("/handoff-limits") });
  const waiting = tasks.filter(
    (task) =>
      task.provider === "firefly-manual" &&
      ["waiting_for_provider", "waiting_for_approval", "paused"].includes(
        task.status,
      ),
  );
  function loadTask(id: string) {
    const task = waiting.find((t) => t.id === id);
    setId(id);
    setPriority(task?.priority || 0);
    setDeps(task?.dependencies || []);
  }
  return (
    <section className="queue-handoffs">
      <div className="actions">
        <Button
          disabled={
            !tasks.some(
              (v) =>
                v.status === "waiting_for_provider" &&
                v.provider === "firefly-manual",
            )
          }
          onClick={() =>
            run(async () => {
              const result = await api(
                `/projects/${p.id}/claim-handoff`,
                jsonBody({}),
              );
              setClaimed(result.title);
            })
          }
        >
          {t("Nhận lượt thủ công tiếp theo", "Claim next manual handoff")}
        </Button>
        <Button
          disabled={!limits}
          onClick={() => {
            loadTask(waiting[0]?.id || "");
            setSlots(limits!.concurrency);
            setRate(limits!.per_minute);
            setOpen(true);
          }}
        >
          {t("Điều phối hàng đợi", "Queue scheduling")}
        </Button>
      </div>
      {claimed && (
        <p>
          {t("Đã nhận lượt", "Claimed handoff")} · {claimed}
        </p>
      )}
      <Modal
        open={open}
        onOpenChange={setOpen}
        title={t("Điều phối lượt thủ công", "Manual handoff scheduling")}
      >
        <h3>
          {t("Giới hạn Firefly của studio", "Studio Firefly handoff limits")}
        </h3>
        <div className="form-row">
          <Field label={t("Số lượt đang làm tối đa", "Concurrent handoffs")}>
            <input
              type="number"
              min="1"
              max="32"
              value={slots}
              onChange={(e) => setSlots(+e.target.value)}
            />
          </Field>
          <Field label={t("Số lượt nhận mỗi phút", "Starts per minute")}>
            <input
              type="number"
              min="1"
              max="120"
              value={rate}
              onChange={(e) => setRate(+e.target.value)}
            />
          </Field>
        </div>
        <Button
          disabled={
            !(
              slots >= 1 &&
              slots <= 32 &&
              rate >= 1 &&
              rate <= 120 &&
              Number.isInteger(slots) &&
              Number.isInteger(rate)
            )
          }
          onClick={() =>
            run(async () => {
              await api("/handoff-limits", {
                method: "PUT",
                body: JSON.stringify({ concurrency: slots, per_minute: rate }),
              });
              await refetch();
            })
          }
        >
          {t("Lưu giới hạn", "Save limits")}
        </Button>
        {!!waiting.length && (
          <>
            <h3>{t("Thứ tự thực hiện", "Task order")}</h3>
            <Field label={t("Tác vụ đang chờ", "Waiting task")}>
              <select value={id} onChange={(e) => loadTask(e.target.value)}>
                {waiting.map((task) => (
                  <option key={task.id} value={task.id}>
                    {task.title} · {task.kind} · v{task.version || 1}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label={t("Ưu tiên (9 là cao nhất)", "Priority (9 is highest)")}
            >
              <input
                type="number"
                min="0"
                max="9"
                value={priority}
                onChange={(e) => setPriority(+e.target.value)}
              />
            </Field>
            <Field label={t("Cần hoàn tất trước", "Must finish first")}>
              <select
                multiple
                value={deps}
                onChange={(e) =>
                  setDeps(Array.from(e.target.selectedOptions, (o) => o.value))
                }
              >
                {tasks
                  .filter(
                    (v) =>
                      v.id !== id &&
                      !["failed", "cancelled"].includes(v.status),
                  )
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.title} · {v.kind} · v{v.version || 1}
                    </option>
                  ))}
              </select>
            </Field>
            <Button
              variant="default"
              disabled={
                !id ||
                !Number.isInteger(priority) ||
                priority < 0 ||
                priority > 9
              }
              onClick={() =>
                run(async () => {
                  await api(`/tasks/${id}/ordering`, {
                    method: "PUT",
                    body: JSON.stringify({ priority, dependencies: deps }),
                  });
                  setOpen(false);
                })
              }
            >
              {t("Lưu thứ tự", "Save task order")}
            </Button>
          </>
        )}
      </Modal>
    </section>
  );
}
