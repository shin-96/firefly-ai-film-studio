import {
  fireflyOrigin,
  hostAccess,
  generationPath,
  type PanelMessage,
  type BrowserStatus,
} from "./contracts.js";
import { inspectFirefly } from "./firefly-page.js";

async function handle(message: PanelMessage): Promise<BrowserStatus> {
  const granted = await chrome.permissions.contains({ origins: [hostAccess] });
  const path = generationPath(message.kind);
  if (!granted) {
    if (message.type === "open")
      await chrome.tabs.create({ url: fireflyOrigin + path });
    return {
      granted,
      message: "Cấp quyền để kiểm tra biểu mẫu hoặc dán prompt thủ công.",
    };
  }
  const tabs = (await chrome.tabs.query({ url: hostAccess })).sort(
    (a, b) => Number(b.active) - Number(a.active),
  );
  const matches = (url?: string) =>
    !!url &&
    new URL(url).origin === fireflyOrigin &&
    new URL(url).pathname.replace(/\/$/, "") === path;
  const target = tabs.find((t) =>
    message.type === "prepare"
      ? t.id === message.tabId && matches(t.url)
      : matches(t.url),
  );
  if (message.type === "open") {
    const tab = target?.id
      ? await chrome.tabs.update(target.id, { active: true })
      : await chrome.tabs.create({ url: fireflyOrigin + path });
    if (!tab) throw new Error("Tab Firefly đã đóng. Mở lại trang.");
    await chrome.windows.update(tab.windowId, { focused: true });
    return { granted, tabId: tab.id };
  }
  if (!target?.id)
    return {
      granted,
      tabId: message.type === "inspect" ? tabs[0]?.id : undefined,
      message: "Mở đúng trang tạo ảnh hoặc video rồi kiểm tra lại.",
    };
  const [frame] = await chrome.scripting.executeScript({
    target: { tabId: target.id },
    func: inspectFirefly,
    args: [path, message.type === "prepare" ? message.plan : null],
  });
  return { granted, tabId: target.id, detected: frame.result };
}
chrome.runtime.onMessage.addListener((msg: PanelMessage, sender, respond) => {
  if (
    sender.id !== chrome.runtime.id ||
    !sender.url?.startsWith(chrome.runtime.getURL("")) ||
    !["image", "video"].includes(msg?.kind) ||
    !["open", "inspect", "prepare"].includes(msg?.type)
  )
    return;
  handle(msg)
    .then(respond)
    .catch((e: Error) => respond({ granted: false, message: e.message }));
  return true;
});
chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch(() => {});
