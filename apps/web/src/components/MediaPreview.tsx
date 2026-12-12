import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import type { Asset } from "../types";
export function AssetPreview({
  asset,
  projectId,
  compact = false,
}: {
  asset: Asset;
  projectId: string;
  compact?: boolean;
}) {
  const { data } = useQuery<{ url: string }>({
    queryKey: ["media-url", projectId, asset.id],
    queryFn: () => api(`/projects/${projectId}/assets/${asset.id}/url`),
    staleTime: 1800000,
  });
  if (!data) return <div className="media-loading">…</div>;
  return asset.media_type === "image" ? (
    <img src={data.url} alt={asset.name} />
  ) : asset.media_type === "video" ? (
    <video
      src={data.url}
      controls={!compact}
      muted={compact}
      preload="metadata"
    />
  ) : (
    <audio src={data.url} controls preload="metadata" />
  );
}
