import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { SystemSection } from "../src/components/SystemSection";
import { createDemoTransport } from "../src/device/demoData";
import { DeviceController } from "../src/device/deviceController";
import { OP } from "../src/device/types";
import { status } from "../protocol.mjs";

it("switches antennas, saves the selection and hides it on legacy firmware", async () => {
  const controller = new DeviceController({ transactStepMs: 5 });
  await controller.attach(createDemoTransport(), "demo");
  try {
    const snapshot = () => controller.getState().snapshot!;
    expect(snapshot().status.rfSwitch).toBe(0);
    await controller.send(OP.TX_POWER, 7, 0, true);
    for (const antenna of [1, 0]) {
      await controller.send(OP.RF_SWITCH, antenna, 0, true);
      expect(snapshot().status.rfSwitch).toBe(antenna);
      expect(snapshot().status.txPower).toBe(7);
      expect(snapshot().detail.saved).toBe(snapshot().detail.revision);
    }
    await expect(controller.send(OP.RF_SWITCH, 2)).rejects.toThrow("参数错误");
    const report = new Uint8Array(40);
    for (const [code, expected] of [[0, null], [1, 0], [2, 1], [3, null]]) {
      report[4] = code!;
      const rfSwitch = status(report).rfSwitch;
      expect(rfSwitch).toBe(expected);
      const html = renderToStaticMarkup(
        <SystemSection controller={controller} busy={false} demo
          snapshot={{ ...snapshot(), status: { ...snapshot().status, rfSwitch } }} />,
      );
      const select = html.match(/<select id="rf-switch-select"[^>]*>.*?<\/select>/)?.[0];
      if (expected === null) {
        expect(select).toBeUndefined();
      } else {
        expect(html).toContain('for="rf-switch-select"');
        expect(select).toContain(`value="${expected}" selected=""`);
        expect(select).toContain('value="0"');
        expect(select).toContain('value="1"');
      }
    }
  } finally {
    await controller.disconnect();
  }
});

it("reads fixed power levels and auto, hiding the control on older firmware", async () => {
  const controller = new DeviceController({ transactStepMs: 5 });
  await controller.attach(createDemoTransport(), "demo");
  try {
    const snapshot = () => controller.getState().snapshot!;
    const render = (txPower: number | null) => renderToStaticMarkup(
      <SystemSection controller={controller} busy={false} demo
        snapshot={{ ...snapshot(), status: { ...snapshot().status, txPower } }} />,
    );
    expect(snapshot().status.txPower).toBe(255);
    for (const level of [0, 10, 4, 255]) {
      await controller.send(OP.TX_POWER, level, 0, true);
      expect(snapshot().status.txPower).toBe(level);
      expect(snapshot().detail.saved).toBe(snapshot().detail.revision);
      expect(render(level)).toContain(`value="${level}" selected=""`);
    }
    await expect(controller.send(OP.TX_POWER, 11)).rejects.toThrow("参数错误");
    const report = new Uint8Array(40);
    for (const code of [0, 12, 254]) {
      report[16] = code;
      expect(render(status(report).txPower)).not.toContain("tx-power-select");
    }
  } finally {
    await controller.disconnect();
  }
});

it("keeps short and long actions independent and hides unsupported choices on old firmware", async () => {
  const controller = new DeviceController({ transactStepMs: 5 });
  await controller.attach(createDemoTransport(), "demo");
  const snapshot = () => controller.getState().snapshot!;
  expect(snapshot().status).toMatchObject({ button: 3, longButton: 1 });
  await controller.send(OP.LONG_BUTTON_MODE, 3);
  expect(snapshot().status).toMatchObject({ button: 3, longButton: 3 });
  await controller.send(OP.BUTTON_MODE, 5);
  expect(snapshot().status).toMatchObject({ button: 5, longButton: 3, connected: true });

  const render = (longButton: number) => renderToStaticMarkup(
    <SystemSection
      controller={controller}
      busy={false}
      demo
      snapshot={{ ...snapshot(), status: { ...snapshot().status, longButton } }}
    />,
  );
  const current = render(3);
  expect(current).toContain("连接 / 断开蓝牙设备");
  expect(current).not.toMatch(/>(连接|断开)蓝牙设备<\/option>/);
  expect(current).toContain("进入 USB 升级模式");
  expect(current).toContain("long-button-mode-select");
  const legacy = render(0);
  expect(legacy).not.toContain("long-button-mode-select");
  expect(legacy).not.toContain("断开蓝牙设备");
  expect(legacy).toContain("短按音量加，长按音量减");
  await controller.disconnect();
});
