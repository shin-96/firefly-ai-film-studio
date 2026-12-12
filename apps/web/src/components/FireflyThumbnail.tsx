import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { useT } from "../store";
export function FireflyThumbnail({
  projectId,
  assetId,
}: {
  projectId: string;
  assetId: string;
}) {
  const t = useT();
  const preview = useQuery<{ src: string }>({
    queryKey: ["firefly-thumbnail", projectId, assetId],
    queryFn: () => api(`/projects/${projectId}/assets/${assetId}/thumbnail`),
    staleTime: 600000,
    retry: false,
  });
  return preview.data ? (
    <figure>
      <img
        src={preview.data.src}
        alt={t("Kết quả sẵn sàng để nhập", "Result ready to import")}
      />
      <figcaption>
        {t(
          "Kết quả sẵn sàng để nhập. Kiểm tra hình và mã phân cảnh trước khi xác nhận.",
          "Result ready to import. Check the preview and shot ID before confirming.",
        )}
      </figcaption>
    </figure>
  ) : (
    <p role="status">
      {preview.isError
        ? String(preview.error)
        : t("Đang tạo hình thu nhỏ…", "Creating thumbnail…")}
    </p>
  );
}
