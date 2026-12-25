let annaRuntime = null;
let connectAttempted = false;

function readSdkUrl() {
  const params = new URLSearchParams(window.location.search);
  const fromQuery = params.get("sdk");
  if (fromQuery) return fromQuery;
  return "/static/anna-apps/_sdk/latest/index.js";
}

export function getAnnaRuntime() {
  return annaRuntime;
}

export function hasAnnaLlm() {
  return Boolean(annaRuntime?.llm?.complete);
}

export async function connectAnnaRuntime() {
  if (connectAttempted) return annaRuntime;
  connectAttempted = true;

  const params = new URLSearchParams(window.location.search);
  const inAnnaHost = params.has("wid") && params.has("t");
  if (!inAnnaHost) return null;

  try {
    const sdkUrl = readSdkUrl();
    const mod = await import(/* @vite-ignore */ sdkUrl);
    const AnnaAppRuntime = mod.AnnaAppRuntime;
    if (!AnnaAppRuntime?.connect) return null;
    annaRuntime = await AnnaAppRuntime.connect();
    return annaRuntime;
  } catch (error) {
    console.warn("Anna 运行时不可用，将使用本地生成。", error);
    annaRuntime = null;
    return null;
  }
}
