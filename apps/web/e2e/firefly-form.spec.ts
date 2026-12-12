import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import path from "node:path";
test("Vietnamese visible controls, exact option matching and ambiguous form fallback", async ({
  page,
}) => {
  const url = "https://firefly.adobe.com/generate/video";
  await page.route(url, (route) =>
    route.fulfill({
      contentType: "text/html; charset=utf-8",
      body: `
    <textarea aria-label="Lời nhắc"></textarea>
    <select aria-label="Mô hình"><option>Model A</option><option>Model B</option></select>
    <input aria-label="Hạt giống" type="text">
    <input aria-label="Âm thanh" type="checkbox">
    <button onclick="throw Error('unexpected submit')">Tạo</button>
  `,
    }),
  );
  await page.goto(url);
  // Exercise the same built function that Chrome serializes into the isolated world.
  const source = await readFile(
    path.resolve(import.meta.dirname, "../../extension/dist/firefly-page.js"),
    "utf8",
  );
  const check = (fields: Record<string, string>) =>
    page.evaluate(
      async ({ source, fields }) => {
        const module = await import(
          URL.createObjectURL(new Blob([source], { type: "text/javascript" }))
        );
        return module.inspectFirefly("/generate/video", {
          prompt: "Hai chú mèo",
          fields,
        });
      },
      { source, fields },
    );
  const outcome = await check({
    model: "Model B",
    seed: "8",
    duration: "5",
    audio: "true",
  });
  expect(outcome.applied).toEqual(
    expect.arrayContaining(["Prompt", "seed", "audio", "model"]),
  );
  expect(outcome.manual).toContain("duration");
  await expect(page.getByRole("textbox", { name: "Lời nhắc" })).toHaveValue(
    "Hai chú mèo",
  );
  await expect(page.getByRole("combobox")).toHaveValue("Model B");
  await page.evaluate(() =>
    document.body.append(document.querySelector("textarea")!.cloneNode()),
  );
  const ambiguous = await check({ model: "Model A" });
  expect(ambiguous.form).toBe(false);
  await expect(page.getByRole("combobox")).toHaveValue("Model B");
});
