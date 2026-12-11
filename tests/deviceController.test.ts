import { describe, expect, it } from "vitest";
import { LHDC_RATE_OP, type DeviceTransport } from "../protocol.mjs";
import { createDemoTransport } from "../src/device/demoData";
import { DeviceController } from "../src/device/deviceController";
import { OP } from "../src/device/types";

describe("DeviceController", () => {
  it("attaches demo transport, validates capabilities, and executes serialized commands", async () => {
    const controller = new DeviceController({
      transactStepMs: 5,
      transactTimeoutMs: 500,
    });

    const attached = await controller.attach(createDemoTransport(), "demo");
    expect(attached).toBe(true);

    const state = controller.getState();
    expect(state.connected).toBe(true);
    expect(state.snapshot?.version.firmware).toBe("AC7925BE-8");
    expect(state.snapshot?.version.protocol).toBe(3);
    expect(state.snapshot?.status.usbRate).toBe(96000);
    expect(state.snapshot?.status.usbBits).toBe(24);
    expect(state.snapshot?.detail.bits).toBe(24);

    // Change volume and verify state updates after poll
    await controller.send(OP.USB_VOLUME, 42);
    expect(controller.getState().snapshot?.status.volume).toBe(42);

    // Change LHDC bitrate with save=true and verify revision === saved
    await controller.send(LHDC_RATE_OP, 3, 0, true);
    const updated = controller.getState().snapshot?.detail;
    expect(updated?.lhdcRate).toBe(3);
    expect(updated?.revision).toBe(updated?.saved);

    await controller.disconnect();
    expect(controller.getState().connected).toBe(false);
  });

  it("rejects devices that do not advertise AC792 capabilities", async () => {
    const invalidTransport: DeviceTransport = {
      raw: {} as HIDDevice,
      async open() {},
      async get(id: number) {
        if (id === 12) {
          const buf = new Uint8Array(16);
          buf[0] = 1;
          buf[2] = 1; // Pico, not AC792 (3)
          return new DataView(buf.buffer);
        }
        throw new Error("unexpected get");
      },
      async set() {},
      async close() {},
    };

    const controller = new DeviceController();
    const ok = await controller.attach(invalidTransport, "hid");
    expect(ok).toBe(false);
    expect(controller.getState().connected).toBe(false);
    expect(controller.getState().notice?.severity).toBe("error");
    expect(controller.getState().notice?.text).toContain("AC792");
  });

  it("treats disconnect during upgrade command (op=7) as submitted", async () => {
    const demo = createDemoTransport();
    let failGets = false;
    const rebootTransport: DeviceTransport = {
      raw: demo.raw,
      open: () => demo.open(),
      get: async (id: number) => {
        if (failGets) throw new Error("device rebooted into downloader");
        return demo.get(id);
      },
      set: async (data: Uint8Array) => {
        await demo.set(data);
        if (data[0] === OP.UPGRADE) {
          failGets = true;
        }
      },
      close: () => demo.close(),
    };

    const controller = new DeviceController({ transactStepMs: 5 });
    await controller.attach(rebootTransport, "hid");
    const result = await controller.send(OP.UPGRADE);
    expect(result).toEqual({ submitted: true });
  });

  it("detaches cleanly after 3 consecutive poll failures", async () => {
    const demo = createDemoTransport();
    let shouldFail = false;
    const flakyTransport: DeviceTransport = {
      raw: demo.raw,
      open: () => demo.open(),
      get: async (id: number) => {
        if (shouldFail) throw new Error("transfer error");
        return demo.get(id);
      },
      set: (d) => demo.set(d),
      close: () => demo.close(),
    };

    const controller = new DeviceController();
    await controller.attach(flakyTransport, "usb");
    expect(controller.getState().connected).toBe(true);

    shouldFail = true;
    await controller.poll();
    await controller.poll();
    expect(controller.getState().connected).toBe(true);

    await controller.poll();
    expect(controller.getState().connected).toBe(false);
    expect(controller.getState().notice?.severity).toBe("error");
  });
});
