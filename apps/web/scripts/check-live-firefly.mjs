// Opt-in smoke test. Uses a disposable Chromium profile and public pages only.
import { chromium } from "@playwright/test";
import { mkdtemp, cp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
let extension = path.resolve(import.meta.dirname, "../../extension/dist");
const profile = await mkdtemp(path.join(tmpdir(), "firefly-live-"));
const pregrant = process.argv.includes("--pregrant");
if (pregrant) {
  const copy = path.join(profile, "assistant");
  await cp(extension, copy, { recursive: true });
  const file = path.join(copy, "manifest.json");
  const manifest = JSON.parse(await readFile(file, "utf8"));
  manifest.host_permissions.push(...manifest.optional_host_permissions);
  delete manifest.optional_host_permissions;
  await writeFile(file, JSON.stringify(manifest));
  extension = copy;
}
const context = await chromium.launchPersistentContext(profile, {
  channel: "chromium",
  headless: pregrant,
  args: [
    "--extension-install-auto-confirm-for-tests=accept",
    "--disable-extensions-except=" + extension,
    "--load-extension=" + extension,
  ],
});
try {
  const worker =
    context.serviceWorkers()[0] ||
    (await context.waitForEvent("serviceworker"));
  const panel = await context.newPage();
  await panel.goto(new URL("diagnostics.html", worker.url()).href);
  if (!pregrant)
    await panel
      .getByRole("button", { name: "Cấp quyền trên firefly.adobe.com" })
      .click();
  const approved = () =>
    panel.evaluate(() =>
      chrome.permissions.contains({ origins: ["https://firefly.adobe.com/*"] }),
    );
  if (!(await approved()))
    await panel.waitForFunction(
      () =>
        chrome.permissions.contains({
          origins: ["https://firefly.adobe.com/*"],
        }),
      null,
      { timeout: 90000 },
    );
  assert.ok(
    await approved(),
    "Chrome host permission required in the isolated test profile",
  );
  for (const kind of ["image", "video"]) {
    const suffix = kind === "image" ? "/generate/images" : "/generate/video";
    const tab = await context.newPage();
    await tab.goto("https://firefly.adobe.com" + suffix, {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });
    await tab
      .getByRole("textbox", { name: "Prompt", exact: true })
      .waitFor({ timeout: 90000 });
    await panel
      .getByRole("button", {
        name: kind === "image" ? "Mở trang tạo ảnh" : "Mở trang tạo video",
      })
      .click();
    const before = await panel.evaluate(
      (kind) => chrome.runtime.sendMessage({ type: "inspect", kind }),
      kind,
    );
    assert.ok(before.detected?.form, JSON.stringify(before));
    const text = "A blue ceramic cup on a wooden table in daylight.";
    const fields =
      kind === "video"
        ? {
            model: "Veo 3.1",
            aspect: "9:16",
            duration: "4",
            resolution: "1080p",
            seed: "42",
          }
        : { model: before.detected.controls.model };
    const result = await panel.evaluate(
      ({ kind, tabId, prompt, fields }) =>
        chrome.runtime.sendMessage({
          type: "prepare",
          kind,
          tabId,
          plan: { prompt, fields },
        }),
      { kind, tabId: before.tabId, prompt: text, fields },
    );
    assert.equal(
      await tab
        .getByRole("textbox", { name: "Prompt", exact: true })
        .inputValue(),
      text,
    );
    if (result.detected.applied.includes("seed"))
      assert.equal(
        await tab
          .getByRole("textbox", { name: "Seed", exact: true })
          .inputValue(),
        "42",
      );
    const after = await panel.evaluate(
      (kind) => chrome.runtime.sendMessage({ type: "inspect", kind }),
      kind,
    );
    const selected = after.detected.controls;
    for (const key of ["model", "resolution", "aspect", "duration"]) {
      if (!result.detected.applied.includes(key)) continue;
      if (key === "aspect") assert.ok(selected[key].includes(fields[key]));
      else if (key === "duration")
        assert.equal(parseFloat(selected[key]), Number(fields[key]));
      else assert.equal(selected[key], fields[key]);
    }
    console.log(
      kind,
      JSON.stringify({
        controls: before.detected.controls,
        applied: result.detected.applied,
        manual: result.detected.manual,
      }),
    );
    await tab.close();
  }
} finally {
  await context.close();
}
