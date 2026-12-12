let token = "";
let bootstrapPromise: Promise<void> | null = null;
export async function connect() {
  if (!bootstrapPromise)
    bootstrapPromise = fetch("/api/bootstrap")
      .then(async (r) => {
        if (!r.ok) throw new Error("Không thể xác thực kết nối localhost");
        token = (await r.json()).token;
      })
      .catch((e) => {
        bootstrapPromise = null;
        throw e;
      });
  return bootstrapPromise;
}
export async function api<T = any>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  await connect();
  const response = await fetch(`/api${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(!(init.body instanceof FormData) && init.body
        ? { "Content-Type": "application/json" }
        : {}),
      ...init.headers,
    },
  });
  if (!response.ok) {
    const error = await response
      .json()
      .catch(() => ({ detail: response.statusText }));
    throw new Error(
      typeof error.detail === "string"
        ? error.detail
        : JSON.stringify(error.detail),
    );
  }
  return response.json();
}
export async function download(path: string, name: string) {
  await connect();
  const response = await fetch(`/api${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    const e = await response.json();
    throw new Error(e.detail);
  }
  saveBlob(await response.blob(), name);
}
export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
export function jsonBody(value: unknown) {
  return { method: "POST", body: JSON.stringify(value) };
}
