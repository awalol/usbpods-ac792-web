import { describe, expect, it } from "vitest";
import {
  DEFAULT_SEED_HEX,
  generateM3ColorTokens,
  SEED_PRESETS,
} from "../src/theme/m3Theme";

describe("Material Design 3 dynamic color system", () => {
  it("generates all required M3 tonal surface and semantic color roles", () => {
    const light = generateM3ColorTokens(DEFAULT_SEED_HEX, false);
    const dark = generateM3ColorTokens(DEFAULT_SEED_HEX, true);

    const requiredKeys = [
      "--md-sys-color-primary",
      "--md-sys-color-on-primary",
      "--md-sys-color-primary-container",
      "--md-sys-color-secondary-container",
      "--md-sys-color-tertiary-container",
      "--md-sys-color-error",
      "--md-sys-color-surface",
      "--md-sys-color-surface-container-lowest",
      "--md-sys-color-surface-container-low",
      "--md-sys-color-surface-container",
      "--md-sys-color-surface-container-high",
      "--md-sys-color-surface-container-highest",
      "--md-sys-color-outline",
      "--md-sys-color-outline-variant",
      "--md-sys-color-inverse-surface",
    ];

    for (const key of requiredKeys) {
      expect(light[key]).toMatch(/^#[0-9a-f]{6}$/i);
      expect(dark[key]).toMatch(/^#[0-9a-f]{6}$/i);
    }

    expect(light["--md-sys-color-surface"]).not.toBe(dark["--md-sys-color-surface"]);
  });

  it("supports every curated seed preset", () => {
    for (const preset of SEED_PRESETS) {
      const tokens = generateM3ColorTokens(preset.hex, true);
      expect(tokens["--md-sys-color-primary"]).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });
});
