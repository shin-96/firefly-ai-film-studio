import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { api, jsonBody } from "../api";
import { useT } from "../store";
import { Button } from "./ui";

export function FireflySend({
  projectId,
  shot,
  kind,
  run,
}: {
  projectId: string;
  shot: { id: string; title: string };
  kind: "image" | "video";
  run: (work: () => Promise<void>) => Promise<void>;
}) {
  const t = useT();
  const [receipt, setReceipt] = useState<{ shotId: string; online: boolean }>();
  return (
    <>
      <Button
        variant="default"
        onClick={() =>
          run(async () => {
            const result = await api<{ online: boolean }>(
              `/projects/${projectId}/firefly-transfer`,
              jsonBody({ shot_id: shot.id, kind }),
            );
            setReceipt({ shotId: shot.id, online: result.online });
          })
        }
      >
        <ExternalLink size={14} />
        {t("Gửi sang Firefly", "Send to Firefly")}
      </Button>
      {receipt?.shotId === shot.id && (
        <small role="status">
          {receipt.online
            ? t(
                "Đã xếp lượt. Xem lại trong bảng tiện ích.",
                "Queued. Review in the extension panel.",
              )
            : t(
                "Đã lưu lượt. Mở bảng tiện ích Chrome và ghép đôi trong Cài đặt.",
                "Handoff saved. Open the Chrome panel and pair in Settings.",
              )}
        </small>
      )}
    </>
  );
}
