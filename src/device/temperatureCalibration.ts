export interface TemperaturePoint {
  mv: number;
  celsius: number;
}

export type TemperatureCalibration = [TemperaturePoint, TemperaturePoint];

export const demoTemperatureCalibration: TemperatureCalibration = [
  { mv: 660, celsius: 25 },
  { mv: 580, celsius: 75 },
];

function isTemperaturePoint(value: unknown): value is TemperaturePoint {
  if (typeof value !== "object" || value === null) return false;
  const { mv, celsius } = value as Partial<TemperaturePoint>;
  return typeof mv === "number" && Number.isInteger(mv) && mv > 0 && mv <= 0xffff &&
    typeof celsius === "number" && Number.isFinite(celsius);
}

export function isTemperatureCalibration(value: unknown): value is TemperatureCalibration {
  return Array.isArray(value) && value.length === 2 &&
    isTemperaturePoint(value[0]) && isTemperaturePoint(value[1]) &&
    value[0].mv !== value[1].mv && value[0].celsius !== value[1].celsius;
}

export function temperatureCalibrationStorageKey(deviceId: string) {
  return `usbpods.vtemp.calibration.v1.${deviceId}`;
}

export function loadTemperatureCalibration(deviceId: string | null): TemperatureCalibration | null {
  if (!deviceId) return null;
  try {
    const stored: unknown = JSON.parse(
      localStorage.getItem(temperatureCalibrationStorageKey(deviceId)) ?? "null",
    );
    return isTemperatureCalibration(stored) ? stored : null;
  } catch {
    return null;
  }
}

export function estimateCoreTemperature(mv: number, [first, second]: TemperatureCalibration) {
  const fraction = (mv - first.mv) / (second.mv - first.mv);
  return {
    celsius: first.celsius + fraction * (second.celsius - first.celsius),
    extrapolated: fraction < 0 || fraction > 1,
  };
}
