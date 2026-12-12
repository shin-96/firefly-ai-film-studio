import { mountAssistant } from "./assistant.js";
import { validateProjects } from "./validation.js";
const root = document.getElementById("app")!;
const apiRoot = "http://127.0.0.1:8765/api";
type Project = {
  id: string;
  name: string;
  shots: {
    id: string;
    title: string;
    image_prompt: string;
    video_prompt: string;
    model_id: string;
    image_model_id?: string;
  }[];
};
let projects: Project[] = [],
  token = "",
  selection = 0;
function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text = "",
  parent: HTMLElement = root,
) {
  const node = document.createElement(tag);
  node.textContent = text;
  parent.append(node);
  return node;
}
function message(text: string) {
  document.getElementById("status")!.textContent = text;
}
async function request(path: string, body?: object) {
  const r = await fetch(`${apiRoot}${path}`, {
    method: body ? "POST" : "GET",
    signal: AbortSignal.timeout(8000),
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const result = await r.json();
  if (r.status === 401 && token) {
    token = "";
    projects = [];
    await chrome.storage.session.remove("token");
    render();
  }
  if (!r.ok)
    throw new Error(
      typeof result.detail === "string"
        ? result.detail
        : "Không thể kết nối studio",
    );
  return result;
}
async function load() {
  const value = await request("/extension/projects", {});
  if (!validateProjects(value)) throw new Error("Dữ liệu studio không hợp lệ");
  projects = value;
  render();
}
function render() {
  root.replaceChildren();
  element("h1", "Firefly Studio");
  element("p", "Trợ lý prompt · Không tự tạo nội dung");
  const status = element("p");
  status.id = "status";
  const diagnostic = element("a", "Chẩn đoán kết nối Firefly");
  diagnostic.href = chrome.runtime.getURL("diagnostics.html");
  diagnostic.target = "_blank";
  if (!token) {
    element("label", "Mã ghép đôi (Cài đặt studio → Tạo mã)");
    const input = element("input");
    input.maxLength = 8;
    input.placeholder = "AB12CD34";
    const button = element("button", "Ghép đôi");
    button.onclick = async () => {
      button.disabled = true;
      try {
        const r = await request("/extension/pair", { code: input.value });
        token = r.token;
        await chrome.storage.session.set({ token });
        await load();
      } catch (e) {
        message(String(e));
      } finally {
        button.disabled = false;
      }
    };
    return;
  }
  mountAssistant(root, request);
  const select = element("select");
  projects.forEach((p, i) => {
    const o = document.createElement("option");
    o.value = String(i);
    o.textContent = p.name;
    select.append(o);
  });
  select.value = String(selection);
  select.onchange = () => {
    selection = +select.value;
    render();
  };
  const project = projects[selection];
  if (!project) {
    element("p", "Chưa có dự án. Mở studio để tạo dự án.");
    return;
  }
  const shots = element("select");
  project.shots.forEach((s, i) => {
    const o = document.createElement("option");
    o.value = String(i);
    o.textContent = `${i + 1}. ${s.title}`;
    shots.append(o);
  });
  const kind = element("select");
  for (const [value, label] of [
    ["image", "Prompt ảnh"],
    ["video", "Prompt video"],
  ]) {
    const o = document.createElement("option");
    o.value = value;
    o.textContent = label;
    kind.append(o);
  }
  const model = element("p"),
    prompt = element("textarea");
  prompt.rows = 18;
  prompt.readOnly = true;
  const settings = element("p");
  const references = element("div");
  let requestNumber = 0;
  const showReferences = async () => {
    const current = ++requestNumber;
    const shot = project.shots[+shots.value];
    references.replaceChildren();
    settings.textContent = "";
    if (!shot) return;
    const data = await request(
      `/extension/projects/${encodeURIComponent(project.id)}/shots/${encodeURIComponent(shot.id)}/references`,
      {},
    );
    if (current !== requestNumber || !references.isConnected) return;
    settings.textContent = `${data.aspect_ratio} · ${data.resolution} · ${data.duration}s${data.seed == null ? "" : " · seed " + data.seed}`;
    for (const ref of data.references) {
      const url = new URL(ref.url, apiRoot);
      if (
        url.origin !== new URL(apiRoot).origin ||
        !url.pathname.startsWith("/api/media/")
      )
        continue;
      const figure = element("figure", "", references);
      const image = element("img", "", figure);
      image.loading = "lazy";
      image.alt = ref.name;
      image.src = url.href;
      element("figcaption", ref.name, figure);
    }
  };
  const update = () => {
    const s = project.shots[+shots.value];
    prompt.value = s
      ? kind.value === "image"
        ? s.image_prompt
        : s.video_prompt
      : "";
    model.textContent = s
      ? `Mô hình đề xuất: ${kind.value === "image" ? s.image_model_id || "—" : s.model_id}`
      : "";
  };
  shots.onchange = () => {
    update();
    void showReferences().catch((e) => message(String(e)));
  };
  kind.onchange = update;
  update();
  void showReferences().catch((e) => message(String(e)));
  const copy = element("button", "Sao chép prompt");
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(prompt.value);
      message("Đã sao chép. Dán thủ công vào Firefly.");
    } catch {
      prompt.focus();
      prompt.select();
      message("Nhấn Ctrl+C để sao chép.");
    }
  };
  const link = element("a", "Mở Adobe Firefly");
  link.href = "https://firefly.adobe.com/";
  link.target = "_blank";
  link.rel = "noreferrer";
  const refresh = element("button", "Làm mới dự án");
  refresh.onclick = () => load().catch((e) => message(String(e)));
  const clear = element("button", "Ngắt ghép đôi trên trình duyệt");
  clear.onclick = async () => {
    let error = "";
    try {
      await request("/extension/unpair", {});
    } catch (e) {
      error =
        "Nếu Studio đang tắt, dùng Thu hồi kết nối khi mở lại. " + String(e);
    }
    token = "";
    projects = [];
    selection = 0;
    await chrome.storage.session.remove(["token", "lastOpened"]);
    render();
    if (error) message(error);
  };
  element(
    "small",
    "Chọn mô hình và ảnh tham chiếu trực tiếp trên Firefly. Tải kết quả rồi nhập vào studio. Không truy cập cookie, token Adobe hoặc API riêng.",
  );
}
chrome.storage.session
  .get("token")
  .then(async (saved) => {
    token = typeof saved.token === "string" ? saved.token : "";
    render();
    if (token) await load();
  })
  .catch((e) => message(String(e)));
