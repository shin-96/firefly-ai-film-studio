import { chromium, expect, test } from "@playwright/test";
import { cp, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

test("panel prepares an authorized form and returns a receipt to the same pending Studio task", async ({
  page,
}, info) => {
  await page.goto("/");
  const auth = await page.evaluate(async () => ({
    Authorization:
      "Bearer " + (await (await fetch("/api/bootstrap")).json()).token,
  }));
  const { project } = await (
    await page.request.post("/api/projects", {
      headers: auth,
      data: {
        name: "Panel receipt",
        shots: [
          {
            id: "receipt-shot",
            title: "Handoff test",
            image_prompt: "A ceramic cup.",
          },
        ],
      },
    })
  ).json();
  const code = (
    await (
      await page.request.post("/api/extension/pairing-code", { headers: auth })
    ).json()
  ).code;
  const extension = info.outputPath("extension");
  await cp(
    path.resolve(import.meta.dirname, "../../extension/dist"),
    extension,
    { recursive: true },
  );
  const manifestPath = path.join(extension, "manifest.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  manifest.host_permissions.push(...manifest.optional_host_permissions);
  delete manifest.optional_host_permissions;
  await writeFile(manifestPath, JSON.stringify(manifest));
  const context = await chromium.launchPersistentContext(
    info.outputPath("profile"),
    {
      channel: "chromium",
      headless: true,
      args: [
        "--disable-extensions-except=" + extension,
        "--load-extension=" + extension,
      ],
    },
  );
  try {
    let disconnected = false;
    await context.route("http://127.0.0.1:8765/**", async (route) => {
      if (
        disconnected &&
        route.request().url().endsWith("/extension/transfers")
      ) {
        await route.abort("connectionrefused");
        return;
      }
      const target = new URL(route.request().url());
      target.port = "8766";
      await route.fulfill({
        response: await route.fetch({ url: target.href }),
      });
    });
    await context.route("https://firefly.adobe.com/**", (route) =>
      route.fulfill({
        contentType: "text/html; charset=utf-8",
        body: '<textarea aria-label="Prompt"></textarea><button>Generate</button>',
      }),
    );
    const worker =
      context.serviceWorkers()[0] ||
      (await context.waitForEvent("serviceworker"));
    const panel = await context.newPage();
    await panel.goto(new URL("sidepanel.html", worker.url()).href);
    const form = await context.newPage();
    await form.goto("https://firefly.adobe.com/generate/images");
    await panel.getByPlaceholder("AB12CD34").fill(code);
    await panel.getByRole("button", { name: "Ghép đôi", exact: true }).click();
    await expect(
      panel.getByText("Studio đã kết nối · Tiện ích đã kết nối"),
    ).toBeVisible();
    disconnected = true;
    await expect(panel.getByText(/Studio mất kết nối/)).toBeVisible({
      timeout: 10000,
    });
    disconnected = false;
    await expect(
      panel.getByText("Studio đã kết nối · Tiện ích đã kết nối"),
    ).toBeVisible({ timeout: 10000 });
    const job = await (
      await page.request.post(
        "/api/projects/" + project.id + "/firefly-transfer",
        { headers: auth, data: { shot_id: "receipt-shot", kind: "image" } },
      )
    ).json();
    await expect(
      panel.getByRole("heading", { name: /receipt-shot/ }),
    ).toBeVisible();
    await expect(form.getByRole("textbox")).toHaveValue("");
    await panel
      .getByRole("button", { name: "Xác nhận điền prompt và thiết lập" })
      .click();
    await expect(form.getByRole("textbox")).toHaveValue("A ceramic cup.");
    await expect(panel.getByText(/Cần chọn thủ công:/)).toContainText(
      "Mô hình",
    );
    const task = async () => {
      const rows = await (
        await page.request.get("/api/tasks", {
          headers: auth,
          params: { project_id: project.id },
        })
      ).json();
      return rows.find((row: { id: string }) => row.id === job.id);
    };
    await expect
      .poll(async () => Boolean((await task()).browser_prepared_at))
      .toBe(true);
    expect((await task()).status).toBe("waiting_for_approval");
    await panel
      .getByRole("button", { name: "Ngắt ghép đôi trên trình duyệt" })
      .click();
    await expect(panel.getByPlaceholder("AB12CD34")).toBeVisible();
    const conn = await (
      await page.request.get("/api/extension/connection", { headers: auth })
    ).json();
    expect(conn).toEqual({ online: false, paired: false });
  } finally {
    await context.close();
  }
});
