export const fireflyOrigin = "https://firefly.adobe.com";
export const hostAccess = fireflyOrigin + "/*";
export type Kind = "image" | "video";
export type FieldName =
  | "model"
  | "aspect"
  | "resolution"
  | "duration"
  | "audio"
  | "seed";
export interface Preparation {
  prompt: string;
  fields: Partial<Record<FieldName, string>>;
}
export type PanelMessage =
  | { type: "open"; kind: Kind }
  | { type: "inspect"; kind: Kind }
  | { type: "prepare"; kind: Kind; tabId: number; plan: Preparation };
export interface Detection {
  pageReady: boolean;
  form: boolean;
  controls: Partial<Record<FieldName, string>>;
  applied: string[];
  manual: string[];
}
export interface BrowserStatus {
  granted: boolean;
  tabId?: number;
  detected?: Detection;
  message?: string;
}
export function generationPath(kind: Kind) {
  return "/generate/" + (kind === "image" ? "images" : "video");
}
