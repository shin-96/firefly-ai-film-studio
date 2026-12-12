export function validateProjects(
  value: unknown,
): value is {
  id: string;
  name: string;
  shots: {
    id: string;
    title: string;
    image_prompt: string;
    video_prompt: string;
    model_id: string;
  }[];
}[] {
  if (!Array.isArray(value)) return false;
  return value.every(
    (p) =>
      p &&
      typeof p.id === "string" &&
      typeof p.name === "string" &&
      Array.isArray(p.shots) &&
      p.shots.every(
        (s: Record<string, unknown>) =>
          s &&
          ["id", "title", "image_prompt", "video_prompt", "model_id"].every(
            (k) => typeof s[k] === "string",
          ),
      ),
  );
}
