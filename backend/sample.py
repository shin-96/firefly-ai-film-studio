from backend.prompt_engine import compile_prompt
from backend.schemas import Bible, Project, Shot, Subtitle

# Original screenplay, sixty distinct beats. Every shot lasts three seconds.
BEATS = [
    (
        "Chiếc cổng yên bình",
        "Wide view of a countryside garden gate; a round tabby head protrudes through the central opening",
        "Tiếng chim và gió. Một buổi chiều tưởng rất bình thường.",
        "",
    ),
    (
        "Một vấn đề hơi tròn",
        "Slow push toward Map's head wedged in the circular iron opening",
        "Mập cố giữ vẻ oai vệ dù đầu đang mắc kẹt.",
        "Ta đang… ngắm cảnh.",
    ),
    (
        "Bốn chân bám đất",
        "Low insert of four white paws bracing on gravel inside the gate",
        "Bốn chân trắng cào sỏi nhưng thân không nhúc nhích.",
        "",
    ),
    (
        "Kéo thử lần nữa",
        "Map gently pulls his head backward; cheeks compress without injury",
        "Mập hít một hơi, kéo đầu rồi khựng lại.",
        "Chắc cổng co lại.",
    ),
    (
        "Khách qua đường",
        "Van enters from the right outside the gate with a springy walk",
        "Vằn vừa đi vừa đuổi một chiếc lá khô.",
        "",
    ),
    (
        "Cái đầu biết nói",
        "Van notices Map's head and freezes with one paw raised",
        "Vằn nhìn cái đầu giữa cổng, tai dựng đứng.",
        "Ủa, cổng nuôi mèo à?",
    ),
    (
        "Giữ thể diện",
        "Map averts his green eyes and lifts his chin proudly",
        "Mập quay mắt, cố tỏ ra đang canh gác.",
        "Ta kiểm tra an ninh.",
    ),
    (
        "Vòng kiểm tra",
        "Van walks around outside the opening inspecting the radial spokes",
        "Vằn vòng quanh cái đầu, ngắm nghía như thợ máy.",
        "Kiểm tra từ sáng hả?",
    ),
    (
        "Đừng hỏi nữa",
        "Map narrows his eyes while keeping his body grounded inside",
        "Mập nheo mắt, tai cụp nhẹ vì xấu hổ.",
        "Cứu trước. Hỏi sau.",
    ),
    (
        "Kế hoạch số một",
        "Van sits upright outside the gate and raises one paw confidently",
        "Vằn giơ một chân như vừa nghĩ ra điều vĩ đại.",
        "Để chuyên gia!",
    ),
    (
        "Nắm hai má",
        "Van places both dark paws gently against Map's white cheeks",
        "Vằn đặt chân lên hai má tròn của Mập.",
        "Thả lỏng mặt ra.",
    ),
    (
        "Một hai ba",
        "Van leans backward gently while Map braces his white paws",
        "Cả hai cùng lấy đà, kéo thật nhẹ.",
        "Một… hai… ba!",
    ),
    (
        "Chuyên gia trượt chân",
        "Van slips backward onto soft grass; Map stays safely in place",
        "Vằn trượt mông xuống cỏ, Mập vẫn nguyên vị trí.",
        "Ta bảo kéo đầu, không kéo cỏ.",
    ),
    (
        "Lá mắc ria",
        "Close-up of a dry leaf dangling from Van's whiskers",
        "Một chiếc lá đung đưa trên ria Vằn.",
        "",
    ),
    (
        "Không buồn cười",
        "Map tries to suppress a smile and then looks stern",
        "Mập suýt cười rồi vội lấy lại vẻ nghiêm.",
        "Không buồn cười.",
    ),
    (
        "Đổi chiến thuật",
        "Van pushes a smooth wooden stick toward the gate with a paw",
        "Vằn kéo tới một que gỗ tròn, không cạnh sắc.",
        "Dùng đòn bẩy!",
    ),
    (
        "Bảo vệ bộ ria",
        "Map pulls his whiskers back as Van holds the stick far from his face",
        "Mập lập tức nhắm mắt, que vẫn ở xa mặt.",
        "Ria ta không phải tay cầm.",
    ),
    (
        "Bỏ que xuống",
        "Van drops the stick harmlessly onto the gravel",
        "Vằn bỏ que, liếc cái cổng như trách nó khó tính.",
        "Phương án này chưa được duyệt.",
    ),
    (
        "Bài tập thở",
        "Van demonstrates a deep breath with an exaggerated chest movement",
        "Vằn phồng ngực làm mẫu một bài thở.",
        "Hít vào, xẹp má!",
    ),
    (
        "Phồng hơn trước",
        "Map inhales and accidentally puffs his cheeks larger",
        "Mập hít quá mạnh, hai má còn phồng hơn.",
        "Sao chật hơn rồi?",
    ),
    (
        "Đúng rồi, thở ra",
        "Van slowly exhales and lowers both paws in a calming gesture",
        "Vằn làm mẫu chậm lại, tay hạ xuống.",
        "Thở ra cơ mà!",
    ),
    (
        "Bụi sỏi",
        "Map exhales softly, stirring a tiny harmless cloud of dust",
        "Mập thở phù, bụi sỏi bay lên trước mũi Vằn.",
        "Phù!",
    ),
    ("Một cái hắt hơi", "Van sneezes once and shakes his head", "Vằn hắt hơi, ria rung bần bật.", "Hắt xì!"),
    (
        "Lần đầu cùng cười",
        "Both cats exchange a brief amused look across the iron circle",
        "Hai con mèo nhìn nhau, cùng bật cười nho nhỏ.",
        "Được rồi, chuyên gia.",
    ),
    (
        "Mồi nhử",
        "Van notices a ceramic bowl near the stone pillar",
        "Vằn thấy chiếc bát sứ bên chân trụ đá.",
        "Có cách văn minh hơn.",
    ),
    (
        "Bát trống",
        "Insert of an empty blue ceramic bowl pushed across the gravel",
        "Chiếc bát xanh trượt tới nhưng bên trong rỗng không.",
        "",
    ),
    (
        "Hy vọng mong manh",
        "Map's green eyes widen as the bowl approaches",
        "Mắt Mập sáng lên khi thấy chiếc bát.",
        "Có cá à?",
    ),
    (
        "Sự thật phũ phàng",
        "Van rotates the empty bowl toward Map with an apologetic expression",
        "Vằn nghiêng bát, để lộ đáy sạch bóng.",
        "Có… tiềm năng có cá.",
    ),
    (
        "Nghề chuyên gia",
        "Map stares silently at Van with one ear angled sideways",
        "Mập im lặng nhìn Vằn rất lâu.",
        "Ngươi làm nghề gì thật?",
    ),
    (
        "Nghề đi ngang",
        "Van shrugs playfully and points down the country path",
        "Vằn chỉ ra con đường mình vừa đi qua.",
        "Đi ngang, bán thời gian.",
    ),
    (
        "Cổng chuyển động",
        "A breeze nudges the entire gate a few centimeters on its hinge",
        "Gió làm cả cánh cổng khẽ xoay, Mập chớp mắt.",
        "Khoan! Nó vừa nhúc nhích.",
    ),
    (
        "Nhìn bản lề",
        "Insert of the left hinge viewed from outside with warm side light",
        "Bản lề nằm bên trái khi nhìn từ ngoài vườn.",
        "",
    ),
    (
        "Góc nhìn bên trong",
        "Reverse view from inside: hinge is on screen right; Map's stocky body is visible",
        "Góc ngược cho thấy thân Mập ở trong, bản lề bên phải.",
        "",
    ),
    (
        "Ngộ ra",
        "Van studies the circular opening and tilts his head thirty degrees",
        "Vằn nghiêng đầu nhìn vòng sắt, mắt bỗng sáng.",
        "Đầu vào được thì ra được.",
    ),
    (
        "Bằng chứng sống",
        "Map rolls his eyes toward the circle around his cheeks",
        "Mập liếc vòng sắt đang ôm chặt hai má.",
        "Lý thuyết rất hay.",
    ),
    (
        "Tái hiện hiện trường",
        "Van demonstrates turning his head sideways, one ear lowered",
        "Vằn làm mẫu nghiêng đầu, hạ một tai xuống.",
        "Lúc vào, ngươi nghiêng thế nào?",
    ),
    (
        "Nhớ lại",
        "Map looks down thoughtfully while his ears rotate slowly",
        "Mập nhớ lại lúc đuổi con bướm qua vòng cổng.",
        "Có con bướm…",
    ),
    (
        "Bướm trở lại",
        "A small yellow butterfly lands on a radial spoke well away from the cats",
        "Đúng lúc ấy, bướm vàng đậu lên nan sắt.",
        "",
    ),
    (
        "Đừng đuổi nữa",
        "Map tracks the butterfly instinctively; Van raises a cautioning paw",
        "Mập nhìn theo bướm, Vằn vội giơ chân ngăn.",
        "Tập trung cứu đầu!",
    ),
    (
        "Thỏa thuận",
        "Map finally relaxes his proud posture and looks directly at Van",
        "Mập thở ra, chịu nhìn thẳng vào bạn.",
        "Được. Ta nghe ngươi.",
    ),
    (
        "Hạ tai trái",
        "Map gently folds his left ear and turns his nose toward his shoulder",
        "Mập hạ tai trái, xoay mũi về vai.",
        "Chậm thôi…",
    ),
    (
        "Chân lùi một bước",
        "Low view of Map's four white paws taking one measured step backward",
        "Bốn chân trắng lùi một bước nhỏ trên sỏi.",
        "",
    ),
    (
        "Má qua vòng",
        "Map's relaxed cheek slips through the circle without force or injury",
        "Một bên má mềm lướt qua vòng sắt.",
        "Đúng rồi!",
    ),
    (
        "Khoảnh khắc tự do",
        "Map withdraws his head fully inside the garden and shakes his fur",
        "Cái đầu cuối cùng thoát ra, lông rung lên trong nắng.",
        "Ra rồi!",
    ),
    (
        "Mất thăng bằng",
        "Map sits down abruptly on soft garden grass with a surprised expression",
        "Mập ngồi phịch xuống cỏ, vẻ oai phong rơi mất.",
        "Ta chủ động ngồi.",
    ),
    (
        "Ăn mừng bên ngoài",
        "Van hops once outside the gate with both front paws raised",
        "Vằn nhảy lên ăn mừng từ phía ngoài cổng.",
        "Chuyên gia thành công!",
    ),
    (
        "Cổng vẫn đóng",
        "Wide two-sided composition shows the cats separated by the closed gate",
        "Hai bạn nhìn nhau qua cổng vẫn đang đóng.",
        "Giờ ngươi vào kiểu gì?",
    ),
    (
        "Lối nhỏ bên cạnh",
        "Van looks toward a small open pedestrian passage beside the right pillar",
        "Vằn chỉ lối đi nhỏ mở sẵn bên trụ phải.",
        "Đi cửa bên.",
    ),
    (
        "Sự im lặng",
        "Map stares at the open side passage with a frozen embarrassed expression",
        "Mập nhìn lối đi rồi nhìn chiếc vòng, không nói nổi.",
        "…",
    ),
    (
        "Đã mở từ đầu",
        "Van enters through the side passage without touching the main gate",
        "Vằn thong thả bước vào từ lối bên.",
        "Nó mở từ đầu mà.",
    ),
    (
        "Lời cảm ơn khó nói",
        "Map sits beside Van and looks down at his white paws",
        "Mập cúi nhìn chân mình, giọng nhỏ đi.",
        "Dù sao thì… cảm ơn.",
    ),
    (
        "Một cái chạm vai",
        "Van gently bumps shoulders with Map, both facing the garden",
        "Vằn chạm vai Mập, không trêu thêm.",
        "Bạn bè mà.",
    ),
    (
        "Nắng cuối chiều",
        "Wide garden view with both cats walking toward the stone pillar",
        "Nắng rải vàng trên hai bóng mèo đi cạnh nhau.",
        "",
    ),
    (
        "Chiếc bát thật",
        "Insert of the blue bowl beside the pillar containing a small cat treat",
        "Trong bát bên trụ có một miếng bánh thưởng.",
        "",
    ),
    (
        "Nhường bạn",
        "Map nudges the bowl toward Van with one white paw",
        "Mập đẩy bát về phía Vằn như trả công.",
        "Phí chuyên gia.",
    ),
    (
        "Bướm ở phía kia",
        "The yellow butterfly flutters through the gate's central opening again",
        "Con bướm vàng lại bay qua vòng tròn.",
        "",
    ),
    (
        "Bản năng thắng thế",
        "Map swivels both ears and turns toward the moving butterfly",
        "Tai Mập xoay theo bướm, chân bắt đầu nhấc.",
        "Chỉ nhìn một chút…",
    ),
    (
        "Lời cảnh báo muộn",
        "Van lifts his head from the bowl, eyes widening in recognition",
        "Vằn ngẩng đầu khỏi bát, nhận ra quá muộn.",
        "Mập, đừng—",
    ),
    (
        "Lại là cái đầu",
        "Map inserts his head gently into the same circle and stops, unharmed",
        "Mập lại thò đầu qua vòng, bốn chân trắng đứng khựng.",
        "Ta đang kiểm tra lần cuối.",
    ),
    (
        "Vòng lặp",
        "Return to the opening wide composition; Van sits beside the gate and sighs fondly",
        "Khung hình trở về như đầu phim. Vằn ngồi xuống thở dài.",
        "Chuyên gia tăng phí nhé.",
    ),
]


def sample_project():
    project = Project(
        id="two-cats",
        name="Hai con mèo và chiếc cổng sắt",
        description="Một cuộc giải cứu nhỏ. Một lòng tự trọng lớn. Và một chiếc cổng quá tròn.",
    )
    project.characters = [
        Bible(
            id="map",
            name="Mập",
            description="Mèo mướp nâu trắng to tròn, kiêu hãnh và hay cáu.",
            identity_prompt="Large stocky brown and white tabby cat, green eyes, pink nose, white chest, four white paws, round face, natural realistic anatomy",
            negative_constraints="Never change green eyes, white chest or four white paws. No clothing.",
            attributes={
                "species": "Cat",
                "personality": "Proud, irritable, secretly kind",
                "voice": "Giọng trầm, hơi gắt",
                "fur": "Brown and white tabby",
                "eyes": "Green",
            },
        ),
        Bible(
            id="van",
            name="Vằn",
            description="Mèo mướp vằn sẫm nhỏ, nhanh nhẹn và tò mò.",
            identity_prompt="Smaller lean dark striped tabby cat, amber eyes, dark brown nose, no white paws, curious expression",
            negative_constraints="Never add white paws or white chest. Keep amber eyes and lean body.",
            attributes={
                "species": "Cat",
                "personality": "Curious, playful, helpful",
                "voice": "Giọng sáng, nhanh, tinh nghịch",
                "fur": "Dark striped tabby",
                "eyes": "Amber",
            },
        ),
    ]
    project.environments = [
        Bible(
            id="garden",
            name="Khu vườn cuối chiều",
            description="Vườn quê, cổng sắt đen có lỗ tròn giữa và nan tỏa, trụ đá, đường sỏi, nắng ấm.",
            identity_prompt="Vietnamese countryside garden, black iron gate with central circular opening and radial spokes, stone pillars, gravel path, warm afternoon sunlight",
            attributes={
                "spatial_rules": "Map stays inside the garden; Van begins outside. Hinge is left from outside, right in reverse. Open pedestrian passage beside the right pillar.",
                "weather": "Clear",
                "sun_direction": "West, screen left in exterior views",
            },
        )
    ]
    project.props = [
        Bible(
            id="gate",
            name="Cổng sắt đen",
            description="Lỗ tròn giữa cổng, nan tỏa, bản lề trái nhìn từ ngoài.",
            identity_prompt="Black iron gate, central circular opening, radial metal spokes, left hinge when viewed from outside.",
        ),
        Bible(
            id="bowl",
            name="Bát sứ xanh",
            description="Bát sứ xanh nhỏ, cạnh tròn.",
            identity_prompt="Small blue ceramic bowl with rounded edges.",
        ),
        Bible(
            id="stick",
            name="Que gỗ",
            description="Que gỗ tròn, nhẵn, không sắc.",
            identity_prompt="Smooth round wooden stick without sharp edges.",
        ),
    ]
    van_dialogue = {6, 8, 10, 11, 12, 16, 18, 19, 21, 23, 25, 28, 30, 34, 36, 39, 43, 46, 48, 50, 52, 58, 60}
    map_only = {1, 2, 3, 4, 7, 9, 15, 20, 27, 29, 31, 33, 35, 37, 40, 41, 42, 43, 44, 45, 49, 57, 59}
    van_only = {5, 10, 14, 16, 18, 19, 21, 23, 25, 30, 34, 36, 46, 48, 50, 58}
    no_characters = {26, 32, 38, 54, 56}
    for index, (title, action, description, dialogue) in enumerate(BEATS):
        number = index + 1
        character_ids = (
            []
            if number in no_characters
            else ["map"]
            if number in map_only
            else ["van"]
            if number in van_only
            else ["map", "van"]
        )
        camera = ["Wide Shot", "Close-Up", "Insert Shot", "Medium Shot", "Two Shot"][index % 5]
        shot = Shot(
            id=f"S{index + 1:03}",
            order=index,
            scene_id=f"SC{index // 10 + 1:02}",
            title=title,
            description=description,
            action=action,
            duration=3,
            character_ids=character_ids,
            environment_id="garden",
            prop_ids=["gate"],
            dialogue=dialogue,
            speaker=("Vằn" if number in van_dialogue else "Mập") if dialogue else "",
            camera=camera,
            movement="Slow Push In" if index % 7 == 1 else "Static",
            lens=24 if camera == "Wide Shot" else 85 if camera == "Close-Up" else 50,
            emotion="Playful tension; restrained comic timing",
            model_id="kling-2.5-turbo",
            status="prompt_ready",
        )
        if index == 32:
            shot.camera = "Reverse Angle"
            shot.lighting = "Reverse view: warm afternoon sunlight from screen right"
        prompts = compile_prompt(project, shot)
        shot.image_prompt, shot.video_prompt = prompts["image"], prompts["video"]
        project.shots.append(shot)
        if dialogue and dialogue != "…":
            project.subtitles.append(
                Subtitle(start=index * 3 + 0.2, end=(index + 1) * 3 - 0.1, text=dialogue)
            )
    project.script = "\n\n".join(
        f"{i + 1:02}. {b[0]}\n{b[2]}" + (f"\n{b[3]}" if b[3] else "") for i, b in enumerate(BEATS)
    )
    return project
