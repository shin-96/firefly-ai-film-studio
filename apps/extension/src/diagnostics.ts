import { mountAssistant } from "./assistant.js";
const root = document.getElementById("diagnostics")!;
const connection = document.createElement("p");
connection.setAttribute("role", "status");
root.append(connection);
async function check() {
  try {
    const base = "http://127.0.0.1:8765/api";
    const health = await fetch(base + "/health");
    if (!health.ok) throw new Error();
    const session = await chrome.storage.session.get("token");
    const paired =
      session.token &&
      (
        await fetch(base + "/extension/check", {
          method: "POST",
          headers: { Authorization: "Bearer " + session.token },
        })
      ).ok;
    connection.textContent =
      "Studio đã kết nối · " +
      (paired ? "Tiện ích đã ghép đôi" : "Ghép đôi trong bảng tiện ích");
  } catch {
    connection.textContent =
      "Studio mất kết nối · Khởi động Studio ở cổng 8765.";
  }
}
void check();
window.setInterval(check, 5000);
mountAssistant(root);
