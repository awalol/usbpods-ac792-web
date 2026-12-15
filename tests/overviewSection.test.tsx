import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { OverviewSection } from "../src/components/OverviewSection";
import { createDemoTransport } from "../src/device/demoData";
import { DeviceController } from "../src/device/deviceController";

it("renders the current headset's battery and hides it on disconnect", async () => {
  const controller = new DeviceController();
  await controller.attach(createDemoTransport(), "demo");
  const base = controller.getState().snapshot!;
  function render(status = base.status) {
    return renderToStaticMarkup(
      <OverviewSection
        snapshot={{ ...base, status }}
        controller={controller}
        busy={false}
        demo
        onNavigate={() => {}}
      />,
    );
  }
  expect(render()).toContain("耳机电量 80%");
  expect(render({ ...base.status, batteryPercent: 10 })).toContain("耳机电量 10%");
  expect(render({ ...base.status, batteryPercent: null })).toContain("电量未上报");
  expect(render({ ...base.status, connected: false })).not.toContain("电量");
  await controller.disconnect();
});
