import { afterEach, describe, expect, it, vi } from "vitest";
import {
  command, edge2Eq, encodeCurve, eqChunks, EQ_USER, hidTransport, usbTransport,
} from "../protocol.mjs";
import { createDemoTransport } from "../src/device/demoData";
import { DeviceController } from "../src/device/deviceController";
import { loadPresets, updatePresets } from "../src/device/edge2Presets";
import { EDGE2, OP } from "../src/device/types";

const curve = {
  preamp: -2,
  bands: Array.from({ length: 14 }, (_, i) => ({
    frequency: 1000 + i, q: 1, type: 0, gain: -1,
  })),
};

afterEach(() => vi.unstubAllGlobals());

describe("EDGE 2 tuning", () => {
  it("encodes two USB chunks and decodes the matching GAIA values", () => {
    const request = command(56, 10, 14, 0x1234, 0x5678);
    const chunks = eqChunks(request, curve);
    expect(chunks.map(chunk => chunk.length)).toEqual([63, 63]);
    expect([...chunks[0].slice(8, 17)]).toEqual([255, 136, 3, 232, 16, 0, 0, 255, 196]);
    expect([...chunks[1].slice(0, 12)]).toEqual([56, 10, 14, 7, 120, 86, 52, 18, 255, 136, 3, 239]);
    const data = new Uint8Array(147);
    data[0] = 1;
    data.set([10, 2, 1, EQ_USER], 10);
    data.set([EQ_USER, 14], 45);
    data.set(encodeCurve(curve), 47);
    expect(edge2Eq(data).tuning?.curve).toEqual(curve);
    data[46] = 15;
    expect(() => edge2Eq(data)).toThrow();
    expect(() => encodeCurve({ ...curve, preamp: NaN })).toThrow();
  });

  it("routes staged payloads to feature 16 in WebHID and WebUSB", async () => {
    const data = new Uint8Array(63);
    const sendFeatureReport = vi.fn();
    await hidTransport({ sendFeatureReport } as unknown as HIDDevice).set(data, 16);
    expect(sendFeatureReport).toHaveBeenCalledWith(16, data);
    const controlTransferOut = vi.fn().mockResolvedValue({ status: "ok" });
    const usb = usbTransport({
      opened: true, claimInterface: vi.fn(), controlTransferOut,
      configuration: {interfaces: [{interfaceNumber: 3, alternates: [{interfaceClass: 255, endpoints: []}]}]},
    } as unknown as USBDevice);
    await usb.open();
    await usb.set(data, 16);
    expect(controlTransferOut).toHaveBeenCalledWith(expect.objectContaining({ value: 16, index: 3 }), data);
  });

  it("loads a named curve after storage round trip and supports overwrite and deletion", () => {
    let storage = "[]";
    vi.stubGlobal("localStorage", {
      getItem: () => storage,
      setItem: (_key: string, data: string) => { storage = data; },
    });
    updatePresets("人声", { name: "人声", id: EQ_USER, curve });
    updatePresets("原厂", { name: "原厂", id: 0, curve: null });
    expect(loadPresets()[0].curve).toEqual(curve);
    updatePresets("人声", { name: "人声", id: EQ_USER, curve: { ...curve, preamp: -3 } });
    expect(loadPresets()).toHaveLength(2);
    expect(loadPresets()[1].curve?.preamp).toBe(-3);
    updatePresets("人声", null);
    expect(loadPresets().map(preset => preset.name)).toEqual(["原厂"]);
    storage = '[{"name":"bad","id":63,"curve":{"bands":[]}}]';
    expect(() => loadPresets()).toThrow();
  });

  it("keeps ANC and EQ independent through preset selection, writing and switching devices", async () => {
    const controller = new DeviceController();
    await controller.startDemoMode();
    await controller.send(OP.EDGE2, EDGE2.refresh);
    await controller.send(OP.EDGE2, EDGE2.eqRead);
    const original = controller.getState().snapshot!.tuning!.curve!;
    await controller.send(OP.EDGE2, EDGE2.eqSelect, 1);
    expect(controller.getState().snapshot?.tuning?.active).toBe(1);
    const edited = { ...original, preamp: -4 };
    await controller.send(OP.EDGE2, EDGE2.eqWrite, edited.bands.length, false, "", edited);
    await controller.send(OP.EDGE2, EDGE2.eqRead);
    expect(controller.getState().snapshot?.tuning).toMatchObject({ active: EQ_USER, curve: edited });
    expect(controller.getState().snapshot?.edge2?.mode).toBe(4);
    await controller.send(OP.CONNECT_SLOT, 2);
    expect(controller.getState().snapshot?.tuning).toBeUndefined();
  });

  it("does not commit a partial upload or query unsupported firmware", async () => {
    const demo = createDemoTransport();
    const controller = new DeviceController();
    let supported = true;
    const set = vi.fn(async (_data: Uint8Array, id?: number) => {
      if (id === 16) throw new Error("upload interrupted");
    });
    await controller.attach({
      ...demo, set,
      async get(id) {
        const reply = await demo.get(id);
        if (id === 3 && !supported) reply.setUint8(38, 0);
        return reply;
      },
    }, "hid");
    await expect(controller.send(56, 10, 14, false, "", curve)).rejects.toThrow(/interrupted/);
    supported = false;
    await controller.poll();
    await expect(controller.send(56, 8)).rejects.toThrow(/更新/);
    expect(set).toHaveBeenCalledTimes(1);
  });
});
