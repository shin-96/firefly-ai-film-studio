from enum import StrEnum
from uuid import uuid4

from pydantic import BaseModel, ConfigDict, Field, model_validator


def uid():
    return str(uuid4())


class Record(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, validate_assignment=True, allow_inf_nan=False)


class ShotStatus(StrEnum):
    draft = "draft"
    prompt_ready = "prompt_ready"
    waiting_for_image = "waiting_for_image"
    generating_image = "generating_image"
    image_review = "image_review"
    image_approved = "image_approved"
    waiting_for_video = "waiting_for_video"
    generating_video = "generating_video"
    video_review = "video_review"
    approved = "approved"
    rejected = "rejected"
    failed = "failed"
    completed = "completed"


class Bible(Record):
    id: str = Field(default_factory=uid, max_length=100)
    name: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=10000)
    identity_prompt: str = Field(default="", max_length=10000)
    negative_constraints: str = ""
    attributes: dict[str, str] = Field(default_factory=dict)
    locked: bool = True
    master_asset_id: str | None = None
    reference_ids: list[str] = Field(default_factory=list)
    reference_labels: dict[str, list[str]] = Field(default_factory=dict)
    version: int = 1


class Shot(Record):
    id: str = Field(default_factory=uid, max_length=100)
    scene_id: str = "SC01"
    order: int = Field(default=0, ge=0)
    title: str = Field(min_length=1, max_length=300)
    description: str = Field(default="", max_length=20000)
    duration: float = Field(default=3, gt=0, le=600)
    character_ids: list[str] = Field(default_factory=list)
    environment_id: str | None = None
    prop_ids: list[str] = Field(default_factory=list)
    action: str = ""
    starting_pose: str = ""
    ending_pose: str = ""
    emotion: str = ""
    dialogue: str = ""
    speaker: str = ""
    camera: str = "Medium Shot"
    movement: str = "Static"
    lens: int = Field(default=50, ge=8, le=1200)
    camera_height: str = "Cat eye level"
    focus: str = "Character eyes"
    lighting: str = "Warm afternoon sunlight from screen left"
    composition: str = "Rule of thirds"
    screen_direction: str = "left-to-right"
    image_prompt: str = ""
    video_prompt: str = ""
    model_id: str = "kling-2.5-turbo"
    image_model_id: str = "gemini-3.0-nano-banana-pro"
    resolution: str = "1080p"
    seed: int | None = None
    reference_ids: list[str] = Field(default_factory=list)
    first_frame_id: str | None = None
    last_frame_id: str | None = None
    asset_ids: list[str] = Field(default_factory=list)
    status: ShotStatus = ShotStatus.draft
    notes: str = ""
    needs_review: bool = False


class Asset(Record):
    id: str = Field(default_factory=uid)
    name: str
    path: str
    media_type: str
    sha256: str
    size: int = Field(ge=0)
    shot_id: str | None = None
    category: str = "reference"
    tags: list[str] = Field(default_factory=list)
    favorite: bool = False
    approved: bool = False
    metadata: dict = Field(default_factory=dict)


class Clip(Record):
    id: str = Field(default_factory=uid)
    asset_id: str
    shot_id: str | None = None
    track: int = Field(default=0, ge=0, le=15)
    start: float = Field(default=0, ge=0)
    in_point: float = Field(default=0, ge=0)
    duration: float = Field(gt=0, le=7200)
    volume: float = Field(default=1, ge=0, le=4)
    speed: float = Field(default=1, ge=0.1, le=4)


class Subtitle(Record):
    id: str = Field(default_factory=uid)
    start: float = Field(ge=0)
    end: float = Field(gt=0)
    text: str = Field(max_length=5000)

    @model_validator(mode="after")
    def times(self):
        if self.end <= self.start:
            raise ValueError("Subtitle end must follow start")
        return self


class PromptBlock(Record):
    id: str = Field(default_factory=uid, max_length=100)
    name: str = Field(min_length=1, max_length=100)
    kind: str = Field(pattern=r"^(image|video)$")
    model_id: str = Field(default="", max_length=100)
    text: str = Field(min_length=1, max_length=4000)
    enabled: bool = True


class Project(Record):
    id: str = Field(default_factory=uid, max_length=100, pattern=r"^[\w-]+$")
    name: str = Field(min_length=1, max_length=200)
    description: str = ""
    genre: str = "Animal comedy"
    visual_style: str = "Photorealistic cinematic animal comedy, natural fur, realistic anatomy"
    language: str = "vi"
    aspect_ratio: str = Field(default="16:9", pattern=r"^(16:9|9:16|1:1)$")
    resolution: str = Field(default="1080p", pattern=r"^(720p|1080p|1440p|4K)$")
    fps: int = Field(default=30, ge=1, le=120)
    target_duration: float = Field(default=180, gt=0, le=7200)
    script: str = ""
    archived: bool = False
    budget: float = Field(default=10000, ge=0)
    reserve_percent: float = Field(default=20, ge=0, le=100)
    actual_credits: float = Field(default=0, ge=0)
    prompt_blocks: list[PromptBlock] = Field(default_factory=list, max_length=50)
    characters: list[Bible] = Field(default_factory=list, max_length=500)
    environments: list[Bible] = Field(default_factory=list, max_length=500)
    props: list[Bible] = Field(default_factory=list, max_length=500)
    shots: list[Shot] = Field(default_factory=list, max_length=5000)
    assets: list[Asset] = Field(default_factory=list, max_length=20000)
    timeline: list[Clip] = Field(default_factory=list, max_length=10000)
    subtitles: list[Subtitle] = Field(default_factory=list, max_length=10000)

    @model_validator(mode="after")
    def identities(self):
        for records in [
            self.prompt_blocks,
            self.shots,
            self.characters,
            self.environments,
            self.props,
            self.assets,
            self.timeline,
            self.subtitles,
        ]:
            ids = [r.id for r in records]
            if len(ids) != len(set(ids)):
                raise ValueError("Duplicate record identifiers")
        return self


class SaveRequest(Record):
    revision: int = Field(ge=1)
    project: Project
    updated_at: str | None = None


class Model(Record):
    id: str = Field(min_length=1, max_length=100)
    name: str = Field(min_length=1, max_length=200)
    kind: str = Field(pattern="^(image|video)$")
    provider: str = "firefly-manual"
    available: bool = False
    resolutions: list[str] = Field(default_factory=lambda: ["1080p"])
    durations: list[int] = Field(default_factory=lambda: [5])
    aspect_ratios: list[str] = Field(default_factory=lambda: ["16:9"])
    max_references: int = Field(default=0, ge=0)
    first_frame: bool = False
    last_frame: bool = False
    audio: bool = False
    seed: bool = False
    quality_rank: int = Field(default=3, ge=1, le=5)
    price: float | None = Field(default=None, ge=0)
    price_unit: str = Field(
        default="unknown", pattern="^(unknown|unlimited|per_image|per_generation|per_second)$"
    )
    unlimited_confirmed: bool = False
    promotion_expires: str | None = None
    last_verified: str | None = None
    documentation_url: str = "https://firefly.adobe.com/"
