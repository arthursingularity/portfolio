export const SCENE_STORAGE_KEY = "sector_studio_scene_data_v3";
export const CLIPBOARD_STORAGE_KEY = "sector_studio_clipboard_v1";
export const PROJECT_NAME_STORAGE_KEY = "sector_studio_project_name";

export function loadProjectNameFromStorage(fallback = "33") {
  if (typeof window === "undefined") return fallback;
  try {
    return localStorage.getItem(PROJECT_NAME_STORAGE_KEY) || fallback;
  } catch {
    return fallback;
  }
}

export function persistProjectNameToStorage(projectName) {
  if (typeof window === "undefined" || !projectName) return;
  try {
    localStorage.setItem(PROJECT_NAME_STORAGE_KEY, projectName);
  } catch (err) {
    console.warn("Erro ao salvar nome no localStorage:", err);
  }
}

export function loadSceneFromStorage() {
  if (typeof window === "undefined") return null;
  try {
    const saved = localStorage.getItem(SCENE_STORAGE_KEY);
    if (!saved) return null;
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) ? parsed : null;
  } catch (err) {
    console.warn("Erro ao ler cenário do localStorage:", err);
    return null;
  }
}

export function persistSceneToStorage(list) {
  if (typeof window === "undefined") return;
  try {
    const sanitizedItems = list.map((item) =>
      item?.props?.markingMode
        ? { ...item, props: { ...item.props, markingMode: false } }
        : item
    );
    localStorage.setItem(SCENE_STORAGE_KEY, JSON.stringify(sanitizedItems));
  } catch (err) {
    console.warn("Erro ao persistir cenário no localStorage:", err);
  }
}

export function loadClipboardFromStorage() {
  if (typeof window === "undefined") return null;
  try {
    const saved = localStorage.getItem(CLIPBOARD_STORAGE_KEY);
    return saved ? JSON.parse(saved) : null;
  } catch {
    return null;
  }
}

export function persistClipboardToStorage(items) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(CLIPBOARD_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore quota errors
  }
}
