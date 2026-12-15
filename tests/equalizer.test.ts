import { afterEach, describe, expect, it, vi } from "vitest";
import { EQ_USER, equalizer, validEqualizer } from "../protocol.mjs";
import { createDemoTransport } from "../src/device/demoData";
import { DeviceController } from "../src/device/deviceController";
import { loadPresets, updatePresets } from "../src/device/eqPresets";
import { OP } from "../src/device/types";

const curve = {
  preamp: -4.5,
  bands: Array.from({ length: 10 }, (_, i) => ({
    frequency: 50 * (i + 1), q: 0.5 + i, type: i % 3, gain: i - 5,
  })),
};

afterEach(() => vi.unstubAllGlobals());

describe("USBPods equalizer", () => {
  it("writes both chunks and keeps the curve across headset changes and bypass", async () => {
    const controller = new DeviceController();
    await controller.startDemoMode();
    const snapshot = () => controller.getState().snapshot!;
    expect(snapshot().equalizer?.enabled).toBe(false);
    await controller.send(OP.EQUALIZER, 1, 10, true, "", curve);
    expect(snapshot().equalizer).toEqual({ enabled: true, error: false, curve });
    await controller.send(OP.CONNECT_SLOT, 2);
    expect(snapshot().status.edge2State).not.toBe(2);
    expect(snapshot().equalizer?.curve).toEqual(curve);
    await controller.send(OP.DISCONNECT);
    await controller.send(OP.EQUALIZER, 0, 10, true, "", curve);
    expect(snapshot().equalizer).toEqual({ enabled: false, error: false, curve });
  });

  it("skips report 17 and rejects writes on old firmware", async () => {
    const demo = createDemoTransport();
    const controller = new DeviceController();
    const get = vi.fn(async (id: number) => {
      const reply = await demo.get(id);
      if (id === 3) reply.setUint8(39, 0);
      return reply;
    });
    const set = vi.fn(demo.set);
    await controller.attach({ ...demo, get, set }, "hid");
    await controller.poll();
    expect(controller.getState().snapshot?.equalizer).toBeUndefined();
    expect(get).not.toHaveBeenCalledWith(17);
    await expect(controller.send(OP.EQUALIZER, 1, 10, true, "", curve)).rejects.toThrow(/更新/);
    expect(set).not.toHaveBeenCalled();
  });

  it("rejects invalid settings and retries a failed second chunk from the beginning", async () => {
    const demo = createDemoTransport();
    const controller = new DeviceController();
    const starts: number[] = [];
    await controller.attach({
      ...demo,
      async set(data, id) {
        if (id === 16) {
          starts.push(data[3]);
          if (starts.length === 2) throw new Error("interrupted");
        }
        await demo.set(data, id);
      },
    }, "hid");
    const write = () => controller.send(OP.EQUALIZER, 1, 10, true, "", curve);
    expect(validEqualizer({ ...curve, bands: curve.bands.slice(1) })).toBe(false);
    await expect(controller.send(OP.EQUALIZER, 1, 10, true, "", {
      ...curve, bands: curve.bands.map(band => ({ ...band, type: 3 })),
    })).rejects.toThrow(/范围/);
    expect(starts).toEqual([]);
    await expect(write()).rejects.toThrow(/interrupted/);
    expect(equalizer(await demo.get(17)).enabled).toBe(false);
    await write();
    expect(starts).toEqual([0, 7, 0, 7]);
    expect(equalizer(await demo.get(17)).curve).toEqual(curve);
  });

  it("stores named curves independently of EDGE 2 presets", () => {
    const storage = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key),
      setItem: (key: string, value: string) => storage.set(key, value),
    });
    const name = "人声";
    const headset = { name, id: 0, curve: null };
    updatePresets(name, headset, "edge2");
    updatePresets(name, { name, id: EQ_USER, curve }, "equalizer");
    expect(loadPresets("equalizer")[0].curve).toEqual(curve);
    expect(() => updatePresets(name, headset, "equalizer")).toThrow();
    updatePresets(name, null, "equalizer");
    expect(loadPresets("equalizer")).toEqual([]);
    expect(loadPresets("edge2")).toEqual([headset]);
  });
});
