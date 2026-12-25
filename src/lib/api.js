const API_BASE = import.meta.env.VITE_API_BASE || "";

export function usesLocalApi() {
  return Boolean(import.meta.env.DEV);
}

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
    ...options,
  });

  let data = null;
  const text = await response.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error("本地接口返回了无法解析的结果。");
    }
  }

  if (!response.ok) {
    throw new Error(data?.error || `本地接口请求失败（${response.status}）。`);
  }

  return data;
}

export async function checkLocalApi() {
  if (!usesLocalApi()) return false;
  try {
    const data = await request("/api/health");
    return Boolean(data?.ok);
  } catch {
    return false;
  }
}

export function apiGet(path) {
  return request(path);
}

export function apiSend(path, method, body) {
  return request(path, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
