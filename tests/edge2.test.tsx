import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { edge2, hidPayload } from "../protocol.mjs";
import { Edge2Section } from "../src/components/Edge2Section";
import { createDemoTransport } from "../src/device/demoData";
import { DeviceController } from "../src/device/deviceController";
import { EDGE2, OP } from "../src/device/types";

function page(controller: DeviceController) {
  const { snapshot, busy } = controller.getState();
  return renderToStaticMarkup(
    <Edge2Section snapshot={snapshot!} busy={busy} controller={controller} onDevices={() => {}} />,
  );
}

describe("MOONDROP EDGE 2", () => {
  it("matches the prompt volume track fill to the reported percentage", async () => {
    const controller = new DeviceController();
    await controller.startDemoMode();
    for (const volume of [0, 64, 100]) {
      await controller.send(OP.EDGE2, EDGE2.volume, volume);
      const html = page(controller);
      expect(html).toContain(`提示音音量 · ${volume}%`);
      const slider = html.match(/<input[^>]*id="prompt-volume"[^>]*>/)?.[0];
      expect(slider).toContain(`--slider-percent:${volume}%`);
    }
  });

  it("decodes padded HID replies and preserves unknown values", () => {
    const data = new Uint8Array(242);
    data.set([14, 1, 0, 0x34, 0x12, 6, 5, 4, 3, 2, 1, 0, 5, 0xff, 101, 1, 0, 1, 0]);
    expect(edge2(hidPayload(14, data))).toMatchObject({
      token: 0x1234, peer: "06:05:04:03:02:01", battery: 0, mode: null,
      prompts: null, volume: null, wear: 1, dual: 0, ldac: 1, lhdc: 0,
    });
    expect(() => edge2(data.subarray(0, 35))).toThrow(/长度/);
    expect(() => edge2(new Uint8Array(36))).toThrow(/版本/);
  });

  it("round trips controls and drops them when switching headsets", async () => {
    const controller = new DeviceController();
    await controller.startDemoMode();
    await controller.send(OP.EDGE2, EDGE2.refresh);
    for (const label of ["1.2.5", "基础降噪", "通透", "抗风噪", "自适应", "提示音音量"]) {
      expect(page(controller)).toContain(label);
    }
    await controller.send(OP.EDGE2, EDGE2.mode, 3);
    await controller.send(OP.EDGE2, EDGE2.volume, 0);
    expect(controller.getState().snapshot?.edge2).toMatchObject({ mode: 3, volume: 0, prompts: 1 });
    await expect(controller.send(OP.EDGE2, EDGE2.mode, 5)).rejects.toThrow(/参数错误/);
    await controller.send(OP.CONNECT_SLOT, 2);
    expect(controller.getState().snapshot?.edge2).toBeUndefined();
    expect(page(controller)).toContain("打开设备页");
    await expect(controller.send(OP.EDGE2, EDGE2.refresh)).rejects.toThrow(/请先连接/);
  });

  it("keeps older firmware usable without querying report 14", async () => {
    const demo = createDemoTransport();
    const controller = new DeviceController();
    let reads = 0;
    await controller.attach({
      ...demo,
      async get(id) {
        if (id === 14) reads++;
        const data = await demo.get(id);
        if (id === 3) data.setUint8(31, 0);
        return data;
      },
    }, "hid");
    await controller.poll();
    expect(page(controller)).toContain("请更新");
    await expect(controller.send(OP.EDGE2)).rejects.toThrow();
    expect(reads).toBe(0);
  });

  it("waits for readback and rejects a stale token or failed verification", async () => {
    const demo = createDemoTransport();
    const controller = new DeviceController({ transactStepMs: 1 });
    let reads = 0;
    await controller.attach({
      ...demo,
      async get(id) {
        const data = await demo.get(id);
        if (id === 14) {
          reads++;
          if (reads === 1) data.setUint8(1, 1);
          if (reads === 3) data.setUint16(2, 0, true);
          if (reads === 4) data.setUint8(1, 5);
        }
        return data;
      },
    }, "usb");
    await controller.send(OP.EDGE2, EDGE2.refresh);
    expect(reads).toBe(2);
    await expect(controller.send(OP.EDGE2, EDGE2.mode, 1)).rejects.toThrow(/替换/);
    await expect(controller.send(OP.EDGE2, EDGE2.mode, 2)).rejects.toThrow(/未能确认/);
    expect(controller.getState().snapshot?.edge2).toBeUndefined();
  });
});
