import { test, expect } from "@playwright/test";
import path from "node:path";

test("sample has 60 shots, four views, search, inspector and persistent autosave", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Từng khung hình, một câu chuyện." }),
  ).toBeVisible();
  await expect(page.locator(".shot-card")).toHaveCount(60);
  await page.screenshot({
    path: path.resolve(
      import.meta.dirname,
      "../../../.runtime/studio-desktop.png",
    ),
  });
  await page.getByRole("textbox", { name: "Tìm phân cảnh" }).fill("Bát trống");
  await expect(page.locator(".shot-card")).toHaveCount(1);
  await page.locator(".shot-card").click();
  await expect(page.locator(".title-input")).toHaveValue("Bát trống");
  await page.locator(".title-input").fill("Bát trống · đã chỉnh sửa");
  await expect(page.getByText("Đã lưu cục bộ")).toBeVisible();
  await page.reload();
  await expect(
    page
      .locator(".shot-card h3")
      .filter({ hasText: "Bát trống · đã chỉnh sửa" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Bảng", exact: true }).click();
  await expect(page.locator("tbody tr")).toHaveCount(60);
  await page.getByRole("button", { name: "Sơ đồ", exact: true }).click();
  await expect(page.locator(".react-flow")).toBeVisible();
  await page.getByRole("button", { name: "Timeline", exact: true }).click();
  await expect(
    page.locator(".board-scroll .timeline-clips>button"),
  ).toHaveCount(60);
  expect(errors).toEqual([]);
});

test("creates a project, imports all 60 Excel shots, compiles and reopens it", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Dự án", exact: true }).last().click();
  await page.getByRole("button", { name: "Dự án mới" }).click();
  const name = `Kiểm thử ${Date.now()}`;
  await page.getByLabel("Tên dự án").fill(name);
  await page.getByLabel("Mô tả", { exact: true }).fill("Dự án kiểm thử cục bộ");
  await page.getByRole("button", { name: "Tạo dự án", exact: true }).click();
  await expect(page.locator(".breadcrumb")).toContainText(name);
  const chooser = page.waitForEvent("filechooser");
  await page
    .getByRole("button", { name: "Nhập storyboard", exact: true })
    .click();
  await (
    await chooser
  ).setFiles(
    path.resolve(
      import.meta.dirname,
      "../../..",
      "examples/two-cats/storyboard.xlsx",
    ),
  );
  await expect(page.getByRole("dialog")).toContainText("60 phân cảnh hợp lệ");
  await page
    .getByRole("button", { name: "Thêm vào storyboard", exact: true })
    .click();
  await expect(page.locator(".shot-card")).toHaveCount(60);
  await expect(page.getByText("Đã lưu cục bộ")).toBeVisible();
  await page.getByRole("button", { name: "Tổng quan", exact: true }).click();
  await page.getByRole("button", { name: "Biên dịch prompt toàn bộ" }).click();
  await expect(page.getByRole("status")).toContainText("Đã hoàn tất");
  await page.reload();
  await expect(page.locator(".breadcrumb")).toContainText(name);
  await expect(page.locator(".shot-card")).toHaveCount(60);
});

test("manual generation stays pending and supports local image approval, rough cut and export", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".shot-card")).toHaveCount(60);
  await page
    .getByRole("button", { name: "Chuẩn bị Firefly", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Hàng đợi", exact: false })
    .first()
    .click();
  await expect(page.locator(".task-row")).toHaveCount(1);
  await expect(page.locator(".task-row")).toContainText("Chờ xác nhận");
  await page.getByRole("button", { name: "Thư viện", exact: true }).click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Nhập media", exact: true }).click();
  await (
    await chooser
  ).setFiles({
    name: "original.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64",
    ),
  });
  await expect(page.locator(".asset-card")).toHaveCount(1);
  await page.getByRole("button", { name: "Duyệt", exact: true }).click();
  await expect(page.getByText("Đã lưu cục bộ")).toBeVisible();
  await page.getByRole("button", { name: "Dựng phim", exact: true }).click();
  await page
    .getByRole("button", { name: "Tạo bản dựng thô", exact: true })
    .click();
  await expect(page.locator(".edit-clip-list>button")).toHaveCount(1);
  await page.getByRole("button", { name: "Xuất phim", exact: true }).click();
  const downloaded = page.waitForEvent("download");
  await page.locator(".export-card").first().getByRole("button").click();
  expect((await downloaded).suggestedFilename()).toBe("firefly-zip.zip");
});

test("Vietnamese bibles, manual director validation and light mode work", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Nhân vật", exact: true }).click();
  await page.getByRole("button", { name: "Thêm mới", exact: true }).click();
  await page.getByLabel("Tên", { exact: true }).fill("Nhân vật thử");
  await page
    .getByLabel("Prompt danh tính (tiếng Anh)")
    .fill("A small amber-eyed tabby cat");
  await expect(page.getByText("Đã lưu cục bộ")).toBeVisible();
  await page
    .getByRole("button", { name: "AI Director", exact: false })
    .first()
    .click();
  await page
    .locator(".code-input")
    .fill(
      '{"shots":[{"title":"Cảnh mới","duration":4,"action":"The cat turns left"}]}',
    );
  await page
    .getByRole("button", { name: "Kiểm tra JSON", exact: true })
    .click();
  await expect(
    page.getByText("1 phân cảnh hợp lệ. Sẽ thêm vào storyboard."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Đổi giao diện sáng tối" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "VI", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("button", { name: /^Storyboard/ })).toBeVisible();
});

test("the compact layout keeps navigation and storyboard usable", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator(".shot-card")).toHaveCount(60);
  await page.screenshot({
    path: path.resolve(
      import.meta.dirname,
      "../../../.runtime/studio-mobile.png",
    ),
  });
  await page.locator(".shot-card").first().getByRole("button",{name:"Chi tiết phân cảnh"}).click();
  const details=page.getByRole("dialog");
  await expect(details.locator(".title-input")).toBeVisible();
  await details.getByRole("button",{name:"Đóng",exact:true}).click();
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("button", { name: "Nhân vật", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Nhân vật", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".sidebar")).not.toHaveClass(/open/);
});

test("short windows use one scroll surface and an expandable storyboard", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto("/");
  const workspace = page.getByRole("main", { name: "Vùng phân cảnh" });
  await expect(page.locator(".shot-card")).toHaveCount(60);
  await expect(page.locator(".bottom-panel .shot-timeline")).toHaveCount(0);
  const before = await workspace.boundingBox();
  expect(before!.height).toBeGreaterThan(440);
  expect(
    await page
      .locator(".board-scroll")
      .evaluate((element) => getComputedStyle(element).overflowY),
  ).toBe("visible");
  await workspace.focus();
  await workspace.press("End");
  await expect(page.locator(".storyboard-grid .add-shot")).toBeInViewport();
  await expect(
    page.getByRole("button", { name: "Mở rộng phân cảnh", exact: true }),
  ).toBeInViewport();
  await page
    .getByRole("button", { name: "Mở rộng phân cảnh", exact: true })
    .click();
  await expect(page.locator(".sidebar")).toBeHidden();
  await expect(page.locator(".inspector")).toBeHidden();
  const expanded = await workspace.boundingBox();
  expect(expanded!.width).toBeGreaterThan(before!.width + 350);
  expect(expanded!.height).toBeGreaterThan(520);
  await workspace.press("Home");
  await page.screenshot({
    path: path.resolve(
      import.meta.dirname,
      "../../../.runtime/storyboard-expanded.png",
    ),
  });
  await page.keyboard.press("Escape");
  await expect(page.locator(".sidebar")).toBeVisible();
  await expect(page.locator(".inspector")).toBeVisible();
});

test("edits a filtered group, merges adjacent shots and compares the resulting prompt", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Cảnh 02", exact: true }).click();
  await page.getByRole("button", { name: "Sửa nhiều phân cảnh" }).click();
  const dialog = page.getByRole("dialog");
  const boxes = dialog.locator(".batch-list input");
  expect(await boxes.count()).toBeLessThan(60);
  await boxes.nth(0).check();
  await boxes.nth(1).check();
  await dialog.getByLabel("Thao tác nhóm").selectOption("duration");
  await dialog.getByLabel("Thời lượng (giây)").fill("4");
  await dialog.getByRole("button", { name: "Áp dụng (2)" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator(".shot-duration").first()).toHaveText("4.0s");
  await page.getByRole("button", { name: "Sửa nhiều phân cảnh" }).click();
  await boxes.nth(0).check();
  await boxes.nth(1).check();
  await dialog.getByLabel("Thao tác nhóm").selectOption("merge");
  await page.screenshot({
    path: path.resolve(
      import.meta.dirname,
      "../../../.runtime/storyboard-batch.png",
    ),
  });
  page.once("dialog", (d) => d.accept());
  await dialog.getByRole("button", { name: "Áp dụng (2)" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator(".shot-duration").first()).toHaveText("8.0s");
  await page
    .locator(".inspector-tabs")
    .getByRole("button", { name: "Prompt", exact: true })
    .click();
  await page.getByRole("button", { name: "So sánh phiên bản prompt" }).click();
  await expect(dialog.locator(".prompt-diff ins").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(page.locator(".shot-card")).toHaveCount(59);
  await page.getByRole("button", { name: "Tạo ảnh", exact: true }).click();
  const planner = page.locator(".model-planner");
  await planner.getByLabel("Mô hình ảnh").selectOption("adobe-firefly-image");
  await planner
    .getByRole("button", { name: "So sánh mô hình phù hợp" })
    .click();
  await expect(planner).toContainText("Chưa có mô hình phù hợp");
  await page
    .getByRole("button", { name: "Thêm vào hàng đợi", exact: true })
    .click();
  await expect(page.locator(".task-row").first()).toContainText(
    "adobe-firefly-image",
  );
});
