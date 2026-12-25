const STORAGE_KEY = "ai-ppt-works";

function readStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeStore(works) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(works));
}

export function loadWorks() {
  return readStore()
    .filter((item) => item && typeof item === "object" && item.id)
    .sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
}

export function saveWork(work) {
  const works = readStore();
  const next = {
    ...work,
    updatedAt: new Date().toISOString(),
  };
  const index = works.findIndex((item) => item.id === next.id);
  if (index >= 0) works[index] = next;
  else works.unshift(next);
  writeStore(works);
  return loadWorks();
}

export function deleteWork(id) {
  writeStore(readStore().filter((item) => item && item.id !== id));
  return loadWorks();
}

export function createWorkId() {
  return `work-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
}
