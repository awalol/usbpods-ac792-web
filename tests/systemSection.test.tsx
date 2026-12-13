import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { SystemSection } from "../src/components/SystemSection";
import { createDemoTransport } from "../src/device/demoData";
import { DeviceController } from "../src/device/deviceController";
import { OP } from "../src/device/types";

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
