import { EQ_USER, validCurve, validEqualizer, type EqCurve } from "../../protocol.mjs";

export interface LocalPreset {
  name: string;
  id: number;
  curve: EqCurve | null;
}

type Target = "edge2" | "equalizer";

function isPreset(value: unknown): value is LocalPreset {
  if (!value || typeof value !== "object") return false;
  const { name, id, curve } = value as Partial<LocalPreset>;
  if (typeof name !== "string" || !name.trim() || name.length > 48) return false;
  if (id === EQ_USER) return validCurve(curve);
  return typeof id === "number" && Number.isInteger(id) && id >= 0 && id <= 31 && curve === null;
}

export function loadPresets(target: Target = "edge2"): LocalPreset[] {
  const items: unknown = JSON.parse(localStorage.getItem(`usbpods.${target}.presets.v1`) ?? "[]");
  if (!Array.isArray(items) || !items.every(isPreset) ||
      (target === "equalizer" && items.some(item => !validEqualizer(item.curve))) ||
      new Set(items.map(item => item.name)).size !== items.length) {
    throw new Error("本地预设数据异常");
  }
  return items;
}

export function updatePresets(name: string, preset: LocalPreset | null, target: Target = "edge2") {
  const items = loadPresets(target).filter(item => item.name !== name);
  if (preset) {
    if (!isPreset(preset) || name !== preset.name ||
        (target === "equalizer" && !validEqualizer(preset.curve))) throw new Error("预设格式错误");
    items.push(preset);
  }
  localStorage.setItem(`usbpods.${target}.presets.v1`, JSON.stringify(items));
  return items;
}
