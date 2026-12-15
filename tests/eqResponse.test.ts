import { describe, expect, it } from "vitest";
import { frequencyAtPosition, positionAtFrequency, responseFor } from "../src/device/eqResponse";

const band = { frequency: 1000, gain: 6, q: 1, type: 0 };

describe("EQ graph", () => {
  it("maps drags logarithmically and clamps at both frequency limits", () => {
    expect(frequencyAtPosition(-1)).toBe(20);
    expect(frequencyAtPosition(2)).toBe(20000);
    expect(frequencyAtPosition(1 / 3)).toBeCloseTo(200);
    for (const hz of [20, 31, 500, 12345, 20000]) {
      expect(frequencyAtPosition(positionAtFrequency(hz))).toBeCloseTo(hz);
    }
  });

  it("combines preamp, gain and Q at the negotiated sample rate", () => {
    for (const rate of [44100, 48000, 96000]) {
      const wide = responseFor({ preamp: -3, bands: [band, band] }, true, rate);
      const narrow = responseFor({ preamp: -3, bands: [band, { ...band, q: 10 }] }, true, rate);
      expect(wide(1000)).toBeCloseTo(9);
      expect(narrow(1000)).toBeCloseTo(9);
      expect(narrow(800)).toBeLessThan(wide(800));
    }
    const skipped = responseFor({ preamp: -2, bands: [{ ...band, frequency: 8000 }] }, true, 16000);
    expect(skipped(5000)).toBe(-2);
  });

  it("maps USBPods shelves separately from EDGE 2 low/high pass filters", () => {
    const sample = (type: number, general: boolean) =>
      responseFor({ preamp: 0, bands: [{ ...band, type }] }, general, 48000);
    for (const hz of [20, 1000, 20000]) {
      expect(sample(1, true)(hz)).toBeCloseTo(sample(10, false)(hz));
      expect(sample(2, true)(hz)).toBeCloseTo(sample(11, false)(hz));
    }
    expect(sample(1, true)(20)).toBeCloseTo(6, 1);
    expect(sample(2, true)(20000)).toBeCloseTo(6, 1);
    expect(sample(1, false)(1000)).toBeCloseTo(-3.01);
    expect(sample(2, false)(1000)).toBeCloseTo(-3.01);
    expect(sample(13, false)(1000)).toBeCloseTo(6);
  });
});
