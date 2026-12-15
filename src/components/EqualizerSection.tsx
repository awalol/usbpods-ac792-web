import type { EqualizerReport } from "../../protocol.mjs";
import type { DeviceController } from "../device/deviceController";
import { OP } from "../device/types";
import { Switch } from "./M3Controls";
import { TuningPanel } from "./TuningPanel";

interface Props {
  report?: EqualizerReport;
  sampleRate?: number;
  controller: DeviceController;
  busy: boolean;
}

export function EqualizerSection({ report, sampleRate, controller, busy }: Props) {
  function toggle(enabled: boolean) {
    if (!report) return;
    void controller.send(OP.EQUALIZER, Number(enabled), report.curve.bands.length, true,
      enabled ? "已启用 USBPods 通用调音" : "已关闭通用调音", report.curve).catch(() => {});
  }

  return (
    <div className="app-stack">
      <section className="md-card md-card--hero">
        <div className="app-row eq-title">
          <h2 className="md-card__title">通用调音</h2>
          {report && (
            <div className="app-row">
              <span>{report.enabled ? "已启用" : "已关闭"}</span>
              <Switch label="启用通用调音" checked={report.enabled} disabled={busy} onChange={toggle} />
            </div>
          )}
        </div>
        <p className="md-card__subtitle">
          {report
            ? "杰理 EQ · 蓝牙编码前生效 · 所有耳机共用已保存的曲线"
            : "请更新 USBPods 固件以使用通用调音。"}
        </p>
        {report?.error && <p className="edge2-error" role="alert">滤波器运行失败，当前音频直通。</p>}
      </section>
      {report && <TuningPanel equalizer={report} sampleRate={sampleRate} controller={controller} busy={busy} />}
    </div>
  );
}
