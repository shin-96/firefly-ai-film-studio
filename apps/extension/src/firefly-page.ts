import type { Detection, FieldName, Preparation } from "./contracts.js";

// Chrome serializes this function into the page's isolated world. Keep its helpers local.
export async function inspectFirefly(
  path: string,
  plan: Preparation | null,
): Promise<Detection> {
  const result: Detection = {
    pageReady: false,
    form: false,
    controls: {},
    applied: [],
    manual: [],
  };
  if (
    location.origin !== "https://firefly.adobe.com" ||
    location.pathname.replace(/\/$/, "") !== path
  )
    return result;
  result.pageReady = document.readyState !== "loading";
  const aliases: Record<FieldName, string[]> = {
    model: ["model", "mô hình"],
    aspect: ["aspect ratio", "tỷ lệ khung hình", "tỉ lệ khung hình"],
    resolution: ["resolution", "độ phân giải"],
    duration: ["duration", "thời lượng"],
    audio: ["audio", "âm thanh"],
    seed: ["seed", "hạt giống"],
  };
  const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLocaleLowerCase();
  let roots: (Document | ShadowRoot)[] = [];
  function refreshRoots() {
    roots = [document];
    for (const root of roots) {
      for (const el of Array.from(root.querySelectorAll("*")))
        if (el.shadowRoot) roots.push(el.shadowRoot);
    }
  }
  refreshRoots();
  function controls(selector: string) {
    const list: HTMLElement[] = [];
    for (const root of roots) {
      list.push(
        ...Array.from(root.querySelectorAll<HTMLElement>(selector)).filter(
          (e) =>
            e.getClientRects().length &&
            e.checkVisibility({
              checkOpacity: true,
              checkVisibilityCSS: true,
            }) &&
            !e.closest('[inert],[aria-hidden="true"]'),
        ),
      );
    }
    return list;
  }
  function name(e: HTMLElement) {
    const root = e.getRootNode() as Document | ShadowRoot;
    const labelled = (e.getAttribute("aria-labelledby") || "")
      .split(/\s+/)
      .map((id) => id && root.getElementById(id)?.textContent)
      .filter(Boolean)
      .join(" ");
    const native =
      e instanceof HTMLInputElement ||
      e instanceof HTMLTextAreaElement ||
      e instanceof HTMLSelectElement
        ? Array.from(e.labels || [])
            .map((l) => l.textContent)
            .join(" ")
        : "";
    return (
      labelled ||
      e.getAttribute("aria-label") ||
      native ||
      e.getAttribute("placeholder") ||
      ""
    ).trim();
  }
  const promptFields = () =>
    controls('textarea,input[type="text"],[contenteditable="true"]').filter(
      (e) =>
        /^(prompt|lời nhắc|câu lệnh|mô tả|describe the (image|video) you want to generate|mô tả (hình ảnh|video).*)$/i.test(
          name(e),
        ) && !e.matches(':disabled,[readonly],[aria-disabled="true"]'),
    );
  result.form = promptFields().length === 1;
  function findField(key: FieldName) {
    const options = controls(
      'select,[role="combobox"],button[aria-haspopup],input[type="number"],input[type="text"],input:not([type]),input[type="checkbox"],[role="switch"]',
    );
    const matches = options.filter((e) => aliases[key].includes(norm(name(e))));
    if (matches.length === 1) return matches[0];
    // Firefly's image model picker exposes its current value in the button name.
    if (!matches.length) {
      const named = controls('button,[role="button"]').filter((e) =>
        aliases[key].some((label) => norm(name(e)).endsWith(" " + label)),
      );
      if (named.length === 1) return named[0];
    }
    return undefined;
  }
  function pickerButton(e: HTMLElement) {
    return (
      e.shadowRoot?.querySelector<HTMLElement>("button") ||
      e.querySelector<HTMLElement>("button") ||
      e
    );
  }
  function value(e: HTMLElement) {
    if (
      e.getAttribute("role") === "combobox" &&
      !(e instanceof HTMLSelectElement)
    ) {
      const button = pickerButton(e);
      if (button !== e)
        return (button.innerText.trim().split("\n")[0] || name(button)).trim();
    }
    if (e instanceof HTMLSelectElement)
      return e.selectedOptions[0]?.textContent?.trim() || "";
    if (e instanceof HTMLInputElement)
      return e.type === "checkbox" ? String(e.checked) : e.value;
    if (e.matches("button") && e.innerText.includes("\n"))
      return e.innerText.trim().split("\n")[0];
    return (
      e.getAttribute("aria-valuetext") ||
      e.getAttribute("aria-checked") ||
      e.innerText ||
      name(e)
    )
      .trim()
      .slice(0, 120);
  }
  const keys = Object.keys(aliases) as FieldName[];
  for (const key of keys) {
    const field = findField(key);
    if (field) result.controls[key] = value(field);
  }
  if (!plan || !result.form) return result;
  function writeText(e: HTMLElement, text: string) {
    if (e instanceof HTMLInputElement || e instanceof HTMLTextAreaElement) {
      const proto =
        e instanceof HTMLInputElement
          ? HTMLInputElement.prototype
          : HTMLTextAreaElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(e, text);
    } else {
      e.focus();
      const range = document.createRange();
      range.selectNodeContents(e);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      if (!document.execCommand("insertText", false, text)) return false;
    }
    e.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    e.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
    return (
      (e instanceof HTMLInputElement || e instanceof HTMLTextAreaElement
        ? e.value
        : e.textContent) === text
    );
  }

  for (const key of keys) {
    const wanted = plan.fields[key];
    if (!wanted) continue;
    const e = findField(key);
    if (!e || e.matches(':disabled,[readonly],[aria-disabled="true"]')) {
      result.manual.push(key);
      continue;
    }
    const matchesValue = (raw: string) => {
      const text = norm(raw);
      if (key === "aspect")
        return text === norm(wanted) || text.endsWith("(" + wanted + ")");
      return (
        text === norm(wanted) ||
        (key === "duration" &&
          [wanted + " seconds", wanted + " giây"].includes(text))
      );
    };
    let ok = matchesValue(value(e));
    if (!ok && e instanceof HTMLSelectElement) {
      const option = Array.from(e.options).find(
        (o) => !o.disabled && norm(o.text) === norm(wanted),
      );
      if (option) {
        e.value = option.value;
        e.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
        ok = norm(value(e)) === norm(wanted);
      }
    } else if (!ok && key === "seed" && e instanceof HTMLInputElement)
      ok = writeText(e, wanted);
    else if (
      !ok &&
      key === "audio" &&
      e instanceof HTMLInputElement &&
      e.type === "checkbox" &&
      ["true", "false"].includes(wanted)
    ) {
      e.click();
      ok = String(e.checked) === wanted;
    } else if (
      !ok &&
      ["model", "aspect", "resolution", "duration"].includes(key)
    ) {
      const button = pickerButton(e);
      if (
        button.matches('button,[role="button"]') &&
        !button.matches(':disabled,[aria-disabled="true"]')
      ) {
        button.click();
        await new Promise((r) => setTimeout(r, 180));
        refreshRoots();
        const lists = controls('[role="listbox"]').filter(
          (l) =>
            e.shadowRoot?.contains(l) || aliases[key].includes(norm(name(l))),
        );
        if (lists.length === 1) {
          const options = controls('[role="option"]').filter(
            (o) =>
              (lists[0].contains(o) ||
                (e.shadowRoot?.contains(lists[0]) && e.contains(o))) &&
              !o.matches('[aria-disabled="true"],[disabled]') &&
              matchesValue(name(o) || o.innerText),
          );
          if (options.length === 1) {
            options[0].click();
            await new Promise((r) => setTimeout(r, 220));
            refreshRoots();
            const current = findField(key);
            ok = !!current && matchesValue(value(current));
          } else button.click();
        }
      }
    }
    (ok ? result.applied : result.manual).push(key);
  }
  // A model change can remount the form. Re-acquire its prompt before writing.
  refreshRoots();
  const current = promptFields();
  if (current.length === 1 && writeText(current[0], plan.prompt))
    result.applied.unshift("Prompt");
  else result.manual.unshift("Prompt");
  return result;
}
