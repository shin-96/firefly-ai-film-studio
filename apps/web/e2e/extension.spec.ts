import { chromium, expect, test } from "@playwright/test";
import path from "node:path";

test("unpacked MV3 side panel pairs, selects models and loses access after revocation", async ({
  page,
}, testInfo) => {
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
    await page.getByRole("button", { name: "Thu hồi kết nối" }).click();
    await expect(page.locator(".pair-code")).toHaveCount(0);
    await panel.getByRole("button", { name: "Làm mới dự án" }).click();
    await expect(panel.locator("#status")).toContainText("chưa được ghép đôi");
  } finally {
    await context.close();
  }
});
