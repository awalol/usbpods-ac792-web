import { describe, expect, it } from "vitest";
import {
  estimateCoreTemperature,
  isTemperatureCalibration,
  type TemperatureCalibration,
} from "../src/device/temperatureCalibration";

const points: TemperatureCalibration = [
  { mv: 660, celsius: -10 },
  { mv: 580, celsius: 50 },
];

describe("VTEMP calibration", () => {
  it("matches both reference points and interpolates in either order", () => {
    expect(estimateCoreTemperature(660, points)).toEqual({ celsius: -10, extrapolated: false });
    expect(estimateCoreTemperature(580, points)).toEqual({ celsius: 50, extrapolated: false });
    expect(estimateCoreTemperature(620, points)).toEqual({ celsius: 20, extrapolated: false });
    expect(estimateCoreTemperature(620, [points[1], points[0]])).toEqual({
      celsius: 20,
      extrapolated: false,
    });
  });

  it("flags readings outside either end of the measured interval", () => {
    expect(estimateCoreTemperature(700, points)).toEqual({ celsius: -40, extrapolated: true });
    expect(estimateCoreTemperature(540, points)).toEqual({ celsius: 80, extrapolated: true });
  });

  it("rejects missing fields, duplicate coordinates, and malformed storage", () => {
    expect(isTemperatureCalibration(points)).toBe(true);
    expect(isTemperatureCalibration(null)).toBe(false);
    expect(isTemperatureCalibration([points[0], null])).toBe(false);
    expect(isTemperatureCalibration([points[0], { mv: 660, celsius: 50 }])).toBe(false);
    expect(isTemperatureCalibration([points[0], { mv: 580, celsius: -10 }])).toBe(false);
    expect(isTemperatureCalibration([points[0], { mv: 0, celsius: 50 }])).toBe(false);
    expect(isTemperatureCalibration([points[0], { mv: 580, celsius: Infinity }])).toBe(false);
    expect(isTemperatureCalibration([points[0], { mv: 580, celsius: "50" }])).toBe(false);
  });
});
