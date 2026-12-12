import re

from backend.schemas import Project, Shot

SHOT_TYPES = [
    "Extreme Wide Shot",
    "Wide Shot",
    "Full Shot",
    "Medium Full Shot",
    "Medium Shot",
    "Medium Close-Up",
    "Close-Up",
    "Extreme Close-Up",
    "Macro",
    "Insert Shot",
    "Two Shot",
    "Reaction Shot",
    "Over the Shoulder",
    "POV",
    "Establishing Shot",
    "Dutch Angle",
    "Reverse Angle",
]
MOVEMENTS = [
    "Static",
    "Dolly In",
    "Dolly Out",
    "Truck Left",
    "Truck Right",
    "Pan Left",
    "Pan Right",
    "Tilt Up",
    "Tilt Down",
    "Orbit",
    "Tracking",
    "Follow",
    "Crane",
    "Handheld",
    "Slow Push In",
    "Rapid Push In",
    "Rack Focus",
    "Whip Pan",
    "First Person Running",
    "Ground-Level Tracking",
]
LENSES = [14, 18, 24, 28, 35, 50, 70, 85, 100, 135, 200]


def reference_ids_for(project: Project, shot: Shot):
    records = [c for c in project.characters if c.id in shot.character_ids]
    records.extend(e for e in project.environments if e.id == shot.environment_id)
    records.extend(p for p in project.props if p.id in shot.prop_ids)
    return list(dict.fromkeys([*shot.reference_ids, *(r.master_asset_id for r in records if r.master_asset_id)]))


def compile_prompt(project: Project, shot: Shot) -> dict:
    characters = [c for c in project.characters if c.id in shot.character_ids]
    environment = next((e for e in project.environments if e.id == shot.environment_id), None)
    props = [p for p in project.props if p.id in shot.prop_ids]
    identities = "; ".join(f"{c.name}: {c.identity_prompt or c.description}" for c in characters)
    constraints = "; ".join(c.negative_constraints for c in characters if c.negative_constraints)
    reference_ids = reference_ids_for(project, shot)
    mapping = (
        "; ".join(f"Reference {i + 1}: asset {a}" for i, a in enumerate(reference_ids))
        or "No approved reference images assigned."
    )
    image = "\n".join(
        [
            f"REFERENCES: {mapping}",
            f"CHARACTER IDENTITY: {identities or 'No characters specified.'}",
            f"ENVIRONMENT: {environment.identity_prompt or environment.description if environment else 'Specify location.'}",
            f"SPATIAL CONTINUITY: {environment.attributes.get('spatial_rules', '') if environment else ''}",
            "PROPS: "
            + (
                "; ".join(f"{p.name}: {p.identity_prompt or p.description}" for p in props)
                or "None specified."
            ),
            f"STARTING POSE: {shot.starting_pose or shot.action or shot.description}",
            f"FRAMING: {shot.camera}; {shot.lens}mm lens; {shot.camera_height}; {shot.composition}; focus on {shot.focus}.",
            f"LIGHTING: {shot.lighting}.",
            f"STYLE: {project.visual_style}.",
            f"LOCKS: Preserve anatomy, fur markings and screen direction ({shot.screen_direction}). {constraints}",
            f"OUTPUT: Single cinematic frame, {project.aspect_ratio}, {shot.resolution}. No captions, no watermark.",
        ]
    )
    video = "\n".join(
        [
            "Preserve the supplied first frame's character identities, fur markings, setting and lighting.",
            f"0.0–{shot.duration * 0.25:.1f}s: {shot.starting_pose or 'Hold the established pose and eyeline'}.",
            f"{shot.duration * 0.25:.1f}–{shot.duration * 0.8:.1f}s: {shot.action or shot.description}.",
            f"{shot.duration * 0.8:.1f}–{shot.duration:.1f}s: {shot.ending_pose or 'Settle naturally; preserve screen direction'}.",
            f"EXPRESSION: {shot.emotion or 'Natural, restrained expression'}.",
            f"CAMERA: {shot.movement}; {shot.camera}; maintain {shot.lens}mm perspective.",
            "PHYSICS: Preserve weight, contact points and the established anatomy and setting.",
            f"DIALOGUE ({project.language}): {shot.dialogue or 'None'}. Speaker: {shot.speaker or 'None'}.",
            f"END POSE: {shot.ending_pose or 'Stable composition suitable for the following cut'}.",
            f"RESTRICTIONS: No additional characters, no teleportation, no identity drift. {constraints}",
        ]
    )
    variables = {
        "shot": shot.title,
        "scene": shot.scene_id,
        "camera": shot.camera,
        "lens": str(shot.lens),
        "duration": str(shot.duration),
        "style": project.visual_style,
        "resolution": shot.resolution,
        "aspect_ratio": project.aspect_ratio,
    }
    for block in project.prompt_blocks:
        model_id = shot.image_model_id if block.kind == "image" else shot.model_id
        if not block.enabled or (block.model_id and block.model_id != model_id):
            continue
        text = re.sub(r"\{([a-z_]+)\}", lambda m: variables.get(m[1], m[0]), block.text)
        if block.kind == "image":
            image += f"\n{block.name}: {text}"
        else:
            video += f"\n{block.name}: {text}"
    return {
        "image": image,
        "video": video,
        "references": reference_ids,
        "warnings": (["Chưa có ảnh tham chiếu được duyệt."] if not reference_ids else [])
        + (
            ["Prompt exceeds 8,000 characters; shorten identity descriptions."]
            if max(len(image), len(video)) > 8000
            else []
        ),
        "explanation_vi": "Ảnh xác lập danh tính và bố cục. Video mô tả chuyển động theo thời gian, giữ nguyên khung đầu.",
    }


def continuity(project: Project):
    warnings = [
        {
            "shot_id": shot.id,
            "rule": "identity",
            "confidence": "recorded_change",
            "message": "Thông tin hoặc tham chiếu đã thay đổi; cần duyệt lại phân cảnh.",
        }
        for shot in project.shots if shot.needs_review
    ]
    for previous, current in zip(project.shots, project.shots[1:]):
        if previous.scene_id != current.scene_id:
            continue
        if previous.screen_direction != current.screen_direction:
            warnings.append(
                {
                    "shot_id": current.id,
                    "rule": "screen_direction",
                    "confidence": "recommendation",
                    "message": "Hướng màn hình thay đổi. Kiểm tra quy tắc 180° và địa lý máy quay.",
                }
            )
        if previous.lighting != current.lighting:
            warnings.append(
                {
                    "shot_id": current.id,
                    "rule": "lighting",
                    "confidence": "recommendation",
                    "message": "Hướng ánh sáng thay đổi trong cùng cảnh.",
                }
            )
    return warnings
