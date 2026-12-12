import {
  hostAccess,
  type Kind,
  type BrowserStatus,
  type PanelMessage,
  type Preparation,
} from "./contracts.js";

const labels: Record<string, string> = {
  model: "Mô hình",
  aspect: "Tỷ lệ",
  resolution: "Độ phân giải",
  duration: "Thời lượng",
  audio: "Âm thanh",
  seed: "Seed",
  Prompt: "Prompt",
};
type Transfer = {
  result_ready: boolean;
  dispatch: string;
  id: string;
  project_id: string;
  shot_id: string;
  title: string;
  kind: Kind;
  version: number;
};
type Detail = {
  id: string;
  shot_id: string;
  title: string;
  kind: Kind;
  prompt: string;
  model: string;
  settings: {
    aspect_ratio?: string;
    resolution?: string;
    seed?: number;
    duration?: number;
  };
  generation_duration: number | null;
  estimate: number | null;
  warnings: string[];
  references: { name: string; url: string }[];
};
type Request = (path: string, body: object) => Promise<any>;
const send = (msg: PanelMessage): Promise<BrowserStatus> =>
  chrome.runtime.sendMessage(msg);
function node<K extends keyof HTMLElementTagNameMap>(
  parent: HTMLElement,
  tag: K,
  text = "",
) {
  const el = document.createElement(tag);
  el.textContent = text;
  parent.append(el);
  return el;
}
export function mountAssistant(root: HTMLElement, request?: Request) {
  const box = node(root, "section");
  node(box, "h2", "Trợ lý Firefly");
  const health = node(
    box,
    "p",
    request
      ? "Đang kết nối Studio…"
      : "Kiểm tra kết nối Studio trong bảng tiện ích.",
  );
  const state = node(box, "p");
  state.setAttribute("role", "status");
  const status = node(box, "pre");
  let kind: Kind = "image",
    active: Detail | undefined,
    inspected: BrowserStatus | undefined,
    ticket = 0;
  function action(label: string, callback: () => Promise<void>, parent = box) {
    const button = node(parent, "button", label);
    button.onclick = async () => {
      button.disabled = true;
      try {
        await callback();
      } catch (e) {
        state.textContent = String(e);
      } finally {
        button.disabled = false;
      }
    };
    return button;
  }
  async function inspect() {
    const current = ++ticket;
    const report = await send({ type: "inspect", kind });
    if (current !== ticket) return;
    inspected = report;
    const d = report.detected;
    status.textContent = [
      "Quyền Firefly: " + (report.granted ? "đã cấp" : "chưa cấp"),
      "Tab Firefly: " + (report.tabId ? "đã phát hiện" : "chưa phát hiện"),
      "Trang tạo " +
        (kind === "image" ? "ảnh" : "video") +
        ": " +
        (d?.pageReady ? "sẵn sàng" : "chưa sẵn sàng"),
      "Biểu mẫu: " +
        (d?.form ? "đã thấy ô Prompt" : "hãy mở trang tạo và kiểm tra lại"),
      ...Object.entries(d?.controls || {}).map(
        ([k, v]) => (labels[k] || k) + " · " + v,
      ),
      report.message || "",
    ]
      .filter(Boolean)
      .join("\n");
  }
  action("Cấp quyền trên firefly.adobe.com", async () => {
    const ok = await chrome.permissions.request({ origins: [hostAccess] });
    if (!ok)
      state.textContent = "Bạn có thể sao chép prompt và dán vào Firefly.";
    await inspect();
  });
  for (const [mode, label] of [
    ["image", "Mở trang tạo ảnh"],
    ["video", "Mở trang tạo video"],
  ] as const) {
    action(label, async () => {
      kind = mode;
      const r = await send({ type: "open", kind });
      state.textContent =
        r.message || "Đang mở trang. Kiểm tra lại khi trang đã tải.";
      await inspect();
    });
  }
  action("Kiểm tra biểu mẫu", inspect);
  void inspect().catch((e) => (state.textContent = String(e)));
  if (!request) return;
  const jobs = node(box, "div"),
    review = node(box, "div");
  let deliveries = "";
  async function select(item: Transfer, open: boolean) {
    const seq = ++ticket;
    const detail: Detail = await request!(
      "/extension/transfers/" + encodeURIComponent(item.id),
      {},
    );
    if (seq !== ticket || !box.isConnected) return;
    active = detail;
    kind = item.kind;
    review.replaceChildren();
    node(
      review,
      "h3",
      item.shot_id + " · " + item.title + " · v" + item.version,
    );
    const fields: Preparation["fields"] = {
      model: detail.model,
      aspect: detail.settings.aspect_ratio,
      resolution: detail.settings.resolution,
    };
    if (kind === "video" && detail.generation_duration != null)
      fields.duration = String(detail.generation_duration);
    if (detail.settings.seed != null)
      fields.seed = String(detail.settings.seed);
    node(
      review,
      "p",
      "Thiết lập yêu cầu · " +
        Object.entries(fields)
          .map(([k, v]) => (labels[k] || k) + " " + v)
          .join(" · "),
    );
    if (kind === "video") {
      node(
        review,
        "p",
        "Thời lượng dựng: " +
          detail.settings.duration +
          "s · Thời lượng tạo: " +
          (fields.duration || "kiểm tra trên Firefly"),
      );
      const label = node(review, "label", "Âm thanh");
      const audio = node(label, "select");
      audio.setAttribute("aria-label", "Âm thanh");
      for (const [v, l] of [
        ["", "Giữ thiết lập Firefly"],
        ["true", "Bật"],
        ["false", "Tắt"],
      ])
        node(audio, "option", l).value = v;
      audio.onchange = () => (fields.audio = audio.value);
    }
    node(
      review,
      "p",
      "Ước tính credit trong Studio: " + (detail.estimate ?? "chưa biết"),
    );
    for (const warning of detail.warnings) node(review, "small", warning);
    const text = node(review, "textarea");
    text.readOnly = true;
    text.rows = 5;
    text.value = detail.prompt;
    text.setAttribute("aria-label", "Prompt của lượt gửi");
    action(
      "Sao chép prompt của lượt",
      async () => {
        try {
          await navigator.clipboard.writeText(detail.prompt);
        } catch {
          text.focus();
          text.select();
          state.textContent = "Nhấn Ctrl+C.";
        }
      },
      review,
    );
    for (const ref of detail.references) {
      const url = new URL(ref.url, "http://127.0.0.1:8765");
      if (
        url.origin !== "http://127.0.0.1:8765" ||
        !url.pathname.startsWith("/api/media/")
      )
        continue;
      action(
        "Lưu ảnh tham chiếu đã duyệt · " + ref.name,
        async () => {
          const response = await fetch(url, {
            signal: AbortSignal.timeout(30000),
          });
          if (!response.ok)
            throw new Error(
              "Chọn lại lượt để làm mới liên kết ảnh tham chiếu.",
            );
          const href = URL.createObjectURL(await response.blob());
          const link = node(review, "a");
          link.href = href;
          link.download = ref.name;
          link.click();
          link.remove();
          setTimeout(() => URL.revokeObjectURL(href), 60000);
        },
        review,
      );
    }
    if (detail.references.length)
      node(
        review,
        "small",
        "Lưu ảnh rồi chọn tệp trong mục tham chiếu trên Firefly.",
      );
    state.textContent = "Chờ bạn kiểm tra và cho phép điền biểu mẫu.";
    action(
      "Xác nhận điền prompt và thiết lập",
      async () => {
        if (active !== detail) return;
        const latest: Detail = await request!(
          "/extension/transfers/" + encodeURIComponent(item.id),
          {},
        );
        if (latest.prompt !== detail.prompt)
          throw new Error("Lượt gửi đã thay đổi. Chọn lại lượt.");
        kind = item.kind;
        await inspect();
        if (!inspected?.tabId || !inspected.detected?.form)
          throw new Error(
            "Chưa thấy đúng biểu mẫu. Mở trang tạo, hoặc sao chép prompt và dán.",
          );
        const result = await send({
          type: "prepare",
          kind,
          tabId: inspected.tabId,
          plan: { prompt: detail.prompt, fields },
        });
        const d = result.detected;
        state.textContent = d?.form
          ? [
              "Đã điền hoặc khớp: " +
                (d.applied.map((k) => labels[k] || k).join(", ") || "—"),
              "Cần chọn thủ công: " +
                (d.manual
                  .map(
                    (k) =>
                      (labels[k] || k) +
                      " " +
                      (fields[k as keyof typeof fields] || ""),
                  )
                  .join(", ") || "—"),
              "Kiểm tra trên Firefly rồi tự bấm Tạo.",
            ].join("\n")
          : result.message || "Biểu mẫu đã thay đổi. Dán prompt thủ công.";
        if (d?.applied.includes("Prompt"))
          await request!(
            "/extension/transfers/" + encodeURIComponent(item.id) + "/prepared",
            {},
          );
        await inspect();
      },
      review,
    );
    if (open && (await chrome.permissions.contains({ origins: [hostAccess] })))
      await send({ type: "open", kind });
    await inspect();
  }
  async function poll() {
    try {
      const items: Transfer[] = await request!("/extension/transfers", {});
      if (!box.isConnected) return;
      health.textContent = "Studio đã kết nối · Tiện ích đã kết nối";
      const next = JSON.stringify(items);
      if (next !== deliveries) {
        deliveries = next;
        jobs.replaceChildren();
        if (!items.length)
          node(
            jobs,
            "small",
            "Chọn một phân cảnh trong Studio rồi bấm Gửi sang Firefly.",
          );
        for (const item of items)
          action(
            item.shot_id + " · " + item.title + " · v" + item.version + (item.result_ready ? " · Kết quả sẵn sàng để xác nhận trong Studio" : ""),
            () => select(item, true),
            jobs,
          );
        if (active && !items.some((i) => i.id === active!.id)) {
          active = undefined;
          review.replaceChildren();
          state.textContent = "Lượt đã rời danh sách chờ.";
        }
        const newest = items.at(-1);
        if (newest) {
          const saved = await chrome.storage.session.get("lastOpened");
          if (!active || saved.lastOpened !== newest.dispatch)
            await select(newest, saved.lastOpened !== newest.dispatch);
          await chrome.storage.session.set({ lastOpened: newest.dispatch });
        }
      }
    } catch (e) {
      if (box.isConnected)
        health.textContent = "Studio mất kết nối · Đang thử lại. " + String(e);
    } finally {
      if (box.isConnected) window.setTimeout(poll, 3500);
    }
  }
  void poll();
}
