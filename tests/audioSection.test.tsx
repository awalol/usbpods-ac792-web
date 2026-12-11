import { beforeAll, describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AudioSection } from "../src/components/AudioSection";
import { createDemoTransport } from "../src/device/demoData";
import { DeviceController } from "../src/device/deviceController";
import type { DeviceSnapshot } from "../src/device/types";

describe("AudioSection codec settings", () => {
  const controller = new DeviceController();
  let base: DeviceSnapshot;

  beforeAll(async () => {
    await controller.attach(createDemoTransport(), "demo");
    base = controller.getState().snapshot!;
  });

  function render(
    detail: Partial<DeviceSnapshot["detail"]> = {},
    status: Partial<DeviceSnapshot["status"]> = {},
  ) {
    return renderToStaticMarkup(
      <AudioSection
        controller={controller}
        busy={false}
        snapshot={{
          ...base,
          detail: { ...base.detail, ...detail },
          status: { ...base.status, ...status },
        }}
      />,
    );
  }

  it.each([
    { preference: 3, actual: 0, expected: ["LDAC"] },
    { preference: 5, actual: 0, expected: ["LHDC V5"] },
    { preference: 3, actual: 1, expected: ["LDAC"] },
    { preference: 3, actual: 5, expected: ["LDAC"] },
    { preference: 5, actual: 3, expected: ["LHDC V5"] },
    { preference: 1, actual: 5, expected: [] },
    { preference: 0, actual: 3, expected: ["LDAC"] },
    { preference: 0, actual: 5, expected: ["LHDC V5"] },
    { preference: 0, actual: 1, expected: [] },
    { preference: 0, actual: 0, expected: ["LDAC", "LHDC V5"] },
  ])("shows settings for preference=$preference, actual=$actual", ({
    preference, actual, expected,
  }) => {
    const html = render({ preference, actual });
    for (const codec of ["LDAC", "LHDC V5"]) {
      for (const control of ["编码模式", "目标码率"]) {
        expect(html.includes(`aria-label="${codec} ${control}"`))
          .toBe(expected.includes(codec));
      }
    }
  });

  it("marks hardware FFT and 400 kbps as defaults and uses them in the demo", () => {
    expect(base.status.ldacMode).toBe(1);
    expect(base.detail.lhdcRate).toBe(2);
    for (const preference of [3, 5]) {
      const html = render({ preference });
      expect(html).toContain("硬件 FFT 优化 · 默认");
      expect(html).not.toContain("软件编码 · 默认");
    }
    const lhdc = render({ preference: 5 });
    expect(lhdc).toContain("400 kbps · 默认");
    expect(lhdc).not.toContain("256 kbps · 默认");
  });

  it("marks software as default when the firmware has no hardware backend", () => {
    for (const preference of [3, 5]) {
      const html = render(
        { preference },
        { ldacBackendMask: 1, lhdcBackendMask: 1 },
      );
      expect(html).toContain("软件编码 · 默认");
      expect(html).not.toContain("硬件 FFT 优化");
    }
  });

  it("keeps old LHDC bitrate controls without advertising unavailable modes", () => {
    const html = render({ preference: 5, actual: 1 }, { lhdcBackendMask: 0 });
    expect(html).toContain('aria-label="LHDC V5 目标码率"');
    expect(html).not.toContain('aria-label="LHDC V5 编码模式"');
  });

  it("hides unsupported codec settings even when selected", () => {
    const html = render({ preference: 5, supported: 1 << 1 });
    expect(html).not.toContain('aria-label="LHDC V5 编码模式"');
    expect(html).not.toContain('aria-label="LHDC V5 目标码率"');
  });
});
