import { chromium, expect, test } from "@playwright/test";
import path from "node:path";
import { execFileSync } from "node:child_process";

test("unpacked MV3 side panel pairs, selects models and loses access after revocation", async ({
  page,
}, testInfo) => {
  // This workflow launches a second browser and encodes and imports a real video.
  test.setTimeout(90_000);
  await page.goto("/");
  await page.getByRole("button", { name: "Cài đặt", exact: true }).click();
  await page.getByRole("button", { name: "Tạo mã ghép đôi" }).click();
  const code = await page.locator(".pair-code").innerText();
  const auth = await page.evaluate(async () => ({
    Authorization: `Bearer ${(await (await fetch("/api/bootstrap")).json()).token}`,
  }));
  const fixture = await page.request.post("/api/projects", {
    headers: auth,
    data: {
      name: "MV3 preview",
      shots: [
        {
          id: "shot",
          title: "Preview",
          image_prompt: "Still frame",
          video_prompt: "Slow pan",
        },
      ],
    },
  });
  const { project } = await fixture.json();
  const url = `/api/projects/${project.id}`;
  const media = await page.request.post(url + "/assets", {
    headers: auth,
    multipart: {
      file: {
        name: "reference.png",
        mimeType: "image/png",
        buffer: Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
          "base64",
        ),
      },
    },
  });
  const state = await media.json();
  state.project.shots[0].reference_ids = [state.asset.id];
  state.project.assets[0].approved = true;
  expect(
    (
      await page.request.put(url, {
        headers: auth,
        data: { project: state.project, revision: state.revision },
      })
    ).ok(),
  ).toBeTruthy();
  const extension = path.resolve(import.meta.dirname, "../../extension/dist");
  const profile = testInfo.outputPath("chromium-profile");
  const context = await chromium.launchPersistentContext(profile, {
    channel: "chromium",
    headless: true,
    args: [
      `--disable-extensions-except=${extension}`,
      `--load-extension=${extension}`,
    ],
  });
  try {
    // The shipped extension uses port 8765. Route its network traffic to the E2E backend.
    await context.route("http://127.0.0.1:8765/**", async (route) => {
      const target = new URL(route.request().url());
      target.port = "8766";
      await route.fulfill({
        response: await route.fetch({ url: target.href }),
      });
    });
    const worker =
      context.serviceWorkers()[0] ||
      (await context.waitForEvent("serviceworker"));
    const panel = await context.newPage();
    await panel.goto(new URL("sidepanel.html", worker.url()).href);
    await panel.getByPlaceholder("AB12CD34").fill(code);
    await panel.getByRole("button", { name: "Ghép đôi", exact: true }).click();
    await expect(panel.getByRole("combobox").first()).toBeVisible();
    await panel
      .getByRole("combobox")
      .first()
      .selectOption({ label: "MV3 preview" });
    await expect(panel.locator("textarea")).toHaveValue("Still frame");
    await expect(
      panel.getByRole("img", { name: "reference.png" }),
    ).toBeVisible();
    await expect
      .poll(() =>
        panel
          .locator("figure img")
          .evaluate((img) => (img as HTMLImageElement).naturalWidth),
      )
      .toBe(1);
    await expect(panel.getByText(/Mô hình đề xuất:/)).toContainText("gemini");
    await panel.getByRole("combobox").last().selectOption("video");
    await expect(panel.getByText(/Mô hình đề xuất:/)).toContainText("kling");
    // Dispatch through the real Studio UI; the paired panel receives the durable task.
    await page.evaluate(
      (id) => localStorage.setItem("projectId", id),
      project.id,
    );
    await page.reload();
    await page
      .getByRole("button", { name: "Gửi sang Firefly", exact: true })
      .click();
    await expect(
      panel.getByRole("heading", { name: /shot · Preview · v1/ }),
    ).toBeVisible();
    const download = panel.waitForEvent("download");
    await panel
      .getByRole("button", {
        name: "Lưu ảnh tham chiếu đã duyệt · reference.png",
      })
      .click();
    expect((await download).suggestedFilename()).toBe("reference.png");
    await expect(panel.getByLabel("Prompt của lượt gửi")).toHaveValue(
      "Slow pan",
    );
    await expect(
      panel.getByText("Ước tính credit trong Studio: chưa biết"),
    ).toBeVisible();
    await expect(panel.getByText(/Quyền Firefly: chưa cấp/)).toBeVisible();
    await page
      .getByRole("button", { name: "Hàng đợi", exact: false })
      .first()
      .click();
    await expect(page.locator(".task-row")).toContainText("Chờ xác nhận");
    const video = testInfo.outputPath("firefly-example.mp4");
    execFileSync(
      "ffmpeg",
      [
        "-v",
        "error",
        "-f",
        "lavfi",
        "-i",
        "color=c=blue:s=96x64:d=1",
        "-c:v",
        "libx264",
        "-y",
        video,
      ],
      { windowsHide: true },
    );
    await page.getByRole("button", { name: "Nhập kết quả Firefly" }).click();
    const modal = page.getByRole("dialog");
    await expect(modal).toContainText("shot · Preview");
    await modal.locator('input[type="file"]').setInputFiles(video);
    await expect(
      modal.getByRole("img", { name: "Kết quả sẵn sàng để nhập" }),
    ).toBeVisible();
    await modal
      .getByRole("button", { name: "Xác nhận và ghi sổ credit" })
      .click();
    await expect(page.locator(".task-row")).toContainText("Hoàn tất");
    const imported = await (
      await page.request.get(url, { headers: auth })
    ).json();
    expect(imported.project.shots[0].status).toBe("video_review");
    expect(imported.project.assets.at(-1).metadata.width).toBe(96);
    await page.getByRole("button", { name: "Cài đặt", exact: true }).click();
    await expect(
      page.getByText("Tiện ích đã kết nối", { exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Thu hồi kết nối" }).click();
    await expect(page.locator(".pair-code")).toHaveCount(0);
    await panel.getByRole("button", { name: "Làm mới dự án" }).click();
    await expect(panel.locator("#status")).toContainText("chưa được ghép đôi");
  } finally {
    await context.close();
  }
});
