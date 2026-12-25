let annaRuntime = null;
let connectPromise = null;

function readSdkUrl() {
  const params = new URLSearchParams(window.location.search);
  const fromQuery = params.get("sdk");
  if (fromQuery) return fromQuery;
  return "/static/anna-apps/_sdk/latest/index.js";
}

function hostInjectedRuntime() {
  const injected = window.anna;
  if (injected?.llm?.complete || injected?.llm?.stream) return injected;
  return null;
}

function inAnnaHost() {
  const params = new URLSearchParams(window.location.search);
  return params.has("wid") && params.has("t");
}

export function getAnnaRuntime() {
  return annaRuntime;
}

export function hasAnnaLlm() {
  return Boolean(annaRuntime?.llm?.complete || annaRuntime?.llm?.stream);
}

export async function connectAnnaRuntime() {
  if (annaRuntime) return annaRuntime;
  if (connectPromise) return connectPromise;

  connectPromise = (async () => {
    const injected = hostInjectedRuntime();
    if (injected) {
      annaRuntime = injected;
      return annaRuntime;
    }

    if (!inAnnaHost()) return null;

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
  })();

  try {
    return await connectPromise;
  } finally {
    if (!annaRuntime) connectPromise = null;
  }
}
