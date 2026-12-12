import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, jsonBody } from "../api";
import { useStudio, useT } from "../store";
import type { ProjectState } from "../types";
import type { Runner } from "./Workspaces";
import { Button, Field } from "./ui";

type Listing = {
  directory: string | null;
  total: number;
  files: { id: string; name: string; size: number }[];
};
export function DownloadInbox({ run }: { run: Runner }) {
  const p = useStudio((s) => s.project)!,
    t = useT(),
    [open, setOpen] = useState(false),
    [shot, setShot] = useState("");
  const url = `/projects/${p.id}/inbox`;
  const { data, error, refetch } = useQuery<Listing>({
    queryKey: ["download-folder", p.id],
    queryFn: () => api(url),
    enabled: open,
    refetchInterval: open ? 5000 : false,
    retry: false,
  });
  return (
    <details
      className="download-inbox"
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>{t("Thư mục nhận kết quả", "Download inbox")}</summary>
      {open && (
        <>
          <p className="muted">
            {data?.directory ||
              t(
                "Chọn thư mục tải về trên máy để xem và nhập kết quả.",
                "Choose a local downloads folder to browse and import results.",
              )}
          </p>
          <div className="actions">
            <Button
              onClick={() =>
                run(async () => {
                  await api(url + "/select", jsonBody({}));
                  await refetch();
                })
              }
            >
              {t("Chọn thư mục nhận", "Choose inbox folder")}
            </Button>
            {data?.directory && (
              <Button
                onClick={() =>
                  run(async () => {
                    await api(url, { method: "DELETE" });
                    await refetch();
                  })
                }
              >
                {t("Ngắt theo dõi", "Disconnect folder")}
              </Button>
            )}
          </div>
          {error && <p role="alert">{error.message}</p>}
          {data?.directory && (
            <>
              <Field label={t("Gắn tệp nhập vào", "Associate imports with")}>
                <select value={shot} onChange={(e) => setShot(e.target.value)}>
                  <option value="">{t("Chỉ thư viện", "Library only")}</option>
                  {p.shots.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
              </Field>
              <p>
                {data.files.length} / {data.total}{" "}
                {t(
                  "tệp media mới nhất · cập nhật mỗi 5 giây",
                  "latest media files · refreshes every 5 seconds",
                )}
              </p>
              <div className="inbox-files">
                {data.files.map((f) => (
                  <div key={f.id} className="version-row">
                    <span>
                      {f.name} · {(f.size / 1048576).toFixed(2)} MB
                    </span>
                    <Button
                      onClick={() =>
                        run(async () => {
                          const response = await api<ProjectState>(
                            url + "/import",
                            jsonBody({ id: f.id, shot_id: shot || null }),
                          );
                          useStudio.getState().hydrate(response);
                        })
                      }
                    >
                      {t("Nhập tệp", "Import file")}
                    </Button>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </details>
  );
}
