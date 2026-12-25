import { apiGet, apiSend, usesLocalApi } from "./api.js";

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

function sortWorks(works) {
  return works
    .filter((item) => item && typeof item === "object" && item.id)
    .sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
}

export async function loadWorks() {
  if (usesLocalApi()) {
    const data = await apiGet("/api/works");
    return sortWorks(Array.isArray(data?.works) ? data.works : []);
  }
  return sortWorks(readStore());
}

export async function loadWork(id) {
  if (usesLocalApi()) {
    const data = await apiGet(`/api/works/${encodeURIComponent(id)}`);
    return data?.work || null;
  }
  return readStore().find((item) => item && item.id === id) || null;
}

export async function saveWork(work) {
  if (usesLocalApi()) {
    const data = await apiSend(`/api/works/${encodeURIComponent(work.id)}`, "PUT", work);
    return sortWorks(Array.isArray(data?.works) ? data.works : []);
  }

  const works = readStore();
  const next = {
    ...work,
    updatedAt: new Date().toISOString(),
  };
  const index = works.findIndex((item) => item.id === next.id);
  if (index >= 0) works[index] = next;
  else works.unshift(next);
  writeStore(works);
  return sortWorks(readStore());
}

export async function deleteWork(id) {
  if (usesLocalApi()) {
    const data = await apiSend(`/api/works/${encodeURIComponent(id)}`, "DELETE");
    return sortWorks(Array.isArray(data?.works) ? data.works : []);
  }
  writeStore(readStore().filter((item) => item && item.id !== id));
  return sortWorks(readStore());
}

export function createWorkId() {
  return `work-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
}
