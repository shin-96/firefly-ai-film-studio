export interface Bible {
  id: string;
  name: string;
  description: string;
  identity_prompt: string;
  negative_constraints: string;
  attributes: Record<string, string>;
  locked: boolean;
  master_asset_id: string | null;
  reference_ids: string[];
  reference_labels?: Record<string, string[]>;
  version: number;
}
export interface Shot {
  id: string;
  scene_id: string;
  order: number;
  title: string;
  description: string;
  duration: number;
  character_ids: string[];
  environment_id: string | null;
  prop_ids: string[];
  action: string;
  starting_pose: string;
  ending_pose: string;
  emotion: string;
  dialogue: string;
  speaker: string;
  camera: string;
  movement: string;
  lens: number;
  camera_height: string;
  focus: string;
  lighting: string;
  composition: string;
  screen_direction: string;
  image_prompt: string;
  video_prompt: string;
  model_id: string;
  image_model_id?: string;
  resolution: string;
  seed: number | null;
  reference_ids: string[];
  first_frame_id: string | null;
  last_frame_id: string | null;
  asset_ids: string[];
  status: string;
  notes: string;
  needs_review: boolean;
}
export interface Asset {
  id: string;
  name: string;
  path: string;
  media_type: string;
  sha256: string;
  size: number;
  shot_id: string | null;
  category: string;
  tags: string[];
  favorite: boolean;
  approved: boolean;
  metadata: Record<string, any>;
}
export interface Clip {
  id: string;
  asset_id: string;
  shot_id: string | null;
  track: number;
  start: number;
  in_point: number;
  duration: number;
  volume: number;
  speed: number;
}
export interface Subtitle {
  id: string;
  start: number;
  end: number;
  text: string;
}
export interface PromptBlock {
  id: string;
  name: string;
  kind: "image" | "video";
  model_id: string;
  text: string;
  enabled: boolean;
}
export interface Project {
  prompt_blocks?: PromptBlock[];
  id: string;
  name: string;
  description: string;
  genre: string;
  visual_style: string;
  language: string;
  aspect_ratio: string;
  resolution: string;
  fps: number;
  target_duration: number;
  script: string;
  archived: boolean;
  budget: number;
  reserve_percent: number;
  actual_credits: number;
  characters: Bible[];
  environments: Bible[];
  props: Bible[];
  shots: Shot[];
  assets: Asset[];
  timeline: Clip[];
  subtitles: Subtitle[];
}
export interface ProjectState {
  project: Project;
  revision: number;
  updated_at?: string;
}
export interface Model {
  id: string;
  name: string;
  kind: string;
  provider: string;
  available: boolean;
  resolutions: string[];
  durations: number[];
  aspect_ratios: string[];
  max_references: number;
  first_frame: boolean;
  last_frame: boolean;
  audio: boolean;
  seed: boolean;
  quality_rank?: number;
  price: number | null;
  price_unit: string;
  unlimited_confirmed: boolean;
  promotion_expires: string | null;
  last_verified: string | null;
  documentation_url: string;
}
export interface Task {
  browser_prepared_at?: number;
  candidate_asset_id?: string;
  settings?: {
    resolution: string;
    aspect_ratio: string;
    duration?: number;
    seed: number | null;
    references: string[];
  };
  priority?: number;
  dependencies?: string[];
  version?: number;
  id: string;
  project_id: string;
  shot_id: string;
  status: string;
  created_at: string;
  kind: string;
  title: string;
  prompt?: string;
  model_id?: string;
  estimated_credits: number | null;
  warnings?: string[];
  provider: string;
  progress: number;
  error?: string;
  output?: string;
}
export interface Cost {
  known_estimate: number;
  unknown_shots: number;
  actual: number;
  remaining: number;
  spendable: number;
  budget: number;
  reserve_percent: number;
}
