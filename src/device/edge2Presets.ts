import { EQ_USER, validCurve, type EqCurve } from "../../protocol.mjs";

export interface LocalPreset {
  name: string;
  id: number;
  curve: EqCurve | null;
}

const key = "usbpods.edge2.presets.v1";

function isPreset(value: unknown): value is LocalPreset {
  if (!value || typeof value !== "object") return false;
  const { name, id, curve } = value as Partial<LocalPreset>;
  if (typeof name !== "string" || !name.trim() || name.length > 48) return false;
  if (id === EQ_USER) return validCurve(curve);
  return typeof id === "number" && Number.isInteger(id) && id >= 0 && id <= 31 && curve === null;
}

export function loadPresets(): LocalPreset[] {
  const items: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
  if (!Array.isArray(items) || !items.every(isPreset) ||
      new Set(items.map(item => item.name)).size !== items.length) {
    throw new Error("本地预设数据异常");
  }
  return items;
}

export function updatePresets(name: string, preset: LocalPreset | null) {
  const items = loadPresets().filter(item => item.name !== name);
  if (preset) {
    if (!isPreset(preset) || name !== preset.name) throw new Error("预设格式错误");
    items.push(preset);
  }
  localStorage.setItem(key, JSON.stringify(items));
  return items;
}
