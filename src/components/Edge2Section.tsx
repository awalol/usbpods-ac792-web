import { useEffect, useState, type CSSProperties } from "react";
import type { DeviceController } from "../device/deviceController";
import { EDGE2, OP, type DeviceSnapshot } from "../device/types";
import { Icon } from "./Icon";
import { TuningPanel } from "./TuningPanel";
import { Button, StatusChip, Switch } from "./M3Controls";

interface Props {
  snapshot: DeviceSnapshot;
  busy: boolean;
  controller: DeviceController;
  onDevices: () => void;
}

const modes = [
  { value: 0, label: "关闭", icon: "volume_up" },
  { value: 2, label: "通透", icon: "hearing" },
  { value: 1, label: "基础降噪", icon: "noise_control_off" },
  { value: 3, label: "抗风噪", icon: "air" },
  { value: 4, label: "自适应", icon: "auto_awesome" },
];

function PromptVolume({ volume, disabled, save }: {
  volume: number;
  disabled: boolean;
  save: (value: number) => void;
}) {
  const [draft, setDraft] = useState(volume);
  return (
    <div className="app-stack">
      <label htmlFor="prompt-volume" className="md-list-item__headline">提示音音量 · {draft}%</label>
      <input id="prompt-volume" className="md-slider" type="range" value={draft}
        style={{ "--slider-percent": `${draft}%` } as CSSProperties}
        disabled={disabled} onChange={(event) => setDraft(event.target.valueAsNumber)} />
      <div className="app-row">
        <Button variant="tonal" disabled={disabled || draft === volume} onClick={() => save(draft)}>
          应用音量
        </Button>
      </div>
    </div>
  );
}

export function Edge2Section({ snapshot, busy, controller, onDevices }: Props) {
  const { status, edge2: report } = snapshot;
  const ready = status.edge2State === 2;
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);

  async function request(action: number, value = 0) {
    setError("");
    setReading(true);
    try {
      await controller.send(OP.EDGE2, action, value, false, action ? "已回读确认耳机设置" : "");
      if (action === EDGE2.dual || action === EDGE2.ldac || action === EDGE2.lhdc) {
        // The headset may have changed a mutually exclusive option as well.
        await controller.send(OP.EDGE2, EDGE2.refresh, 0, false, "");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setReading(false);
    }
  }

  useEffect(() => {
    if (!ready) return;
    // Cancel the first mount's deferred read when StrictMode remounts the page.
    const timer = window.setTimeout(() => void request(EDGE2.refresh), 0);
    return () => window.clearTimeout(timer);
  }, [controller, ready]);

  if (!ready) {
    return (
      <section className="md-card md-card--hero app-stack">
        <h2 className="md-card__title">MOONDROP EDGE 2</h2>
        {status.edge2State === 0 ? (
          <p className="md-card__subtitle">当前 USBPods 固件缺少耳机控制接口，请更新到支持 EDGE 2 的版本。</p>
        ) : (
          <>
            <p className="md-card__subtitle">请在「设备」页将 MOONDROP EDGE 2 连接到 USBPods。</p>
            <div className="app-row"><Button icon="devices" onClick={onDevices}>打开设备页</Button></div>
          </>
        )}
      </section>
    );
  }

  const disabled = busy || reading;
  const battery = report?.battery ?? status.batteryPercent;
  function toggle(field: "prompts" | "wear" | "dual" | "ldac" | "lhdc", label: string) {
    const current = report?.[field];
    return (
      <div className="md-list-item">
        <span className="md-list-item__headline">{label}</span>
        {current == null ? <span className="md-card__subtitle">未读取</span> : (
          <Switch label={label} checked={current === 1} disabled={disabled}
            onChange={(checked) => void request(EDGE2[field], Number(checked))} />
        )}
      </div>
    );
  }

  return (
    <div className="app-stack">
      <section className="md-card md-card--hero">
        <div className="md-card__header edge2-header">
          <div>
            <h2 className="md-card__title">MOONDROP EDGE 2</h2>
            <p className="md-card__subtitle md-mono">{status.peer}</p>
          </div>
          <Button variant="outlined" icon="refresh" disabled={disabled} onClick={() => void request(EDGE2.refresh)}>
            {reading ? "正在回读…" : "刷新状态"}
          </Button>
        </div>
        <div className="app-row" aria-live="polite">
          <StatusChip icon="battery_full" tone="primary">{battery == null ? "电量未知" : `${battery}%`}</StatusChip>
          <span className="md-card__subtitle">耳机固件 {report?.firmware || "—"}</span>
        </div>
        {error && <p role="alert" className="edge2-error">{error}</p>}
      </section>
      {report && !error && (
          <section className="md-card md-card--filled app-stack">
            <h3 className="md-card__title">降噪与通透</h3>
            {report.mode == null ? <p className="md-card__subtitle">未读取到有效模式，请刷新状态。</p> : (
              <div className="edge2-modes" role="group" aria-label="降噪与通透">
                {modes.map(({ value, icon, label }) => (
                  <button type="button" key={value} aria-pressed={report.mode === value} disabled={disabled}
                    onClick={() => { if (value !== report.mode) void request(EDGE2.mode, value); }}>
                    <Icon name={icon} filled={value === report.mode} />
                    {label}
                  </button>
                ))}
              </div>
            )}
          </section>
      )}
      {status.edge2Eq ? (
        <TuningPanel tuning={snapshot.tuning} controller={controller} busy={disabled} />
      ) : (
        <section className="md-card md-card--filled">
          <h3 className="md-card__title">调音设置</h3>
          <p className="md-card__subtitle">请更新 USBPods 固件以使用调音设置。</p>
        </section>
      )}
      {report && !error && (
          <div className="app-grid-2">
            <section className="md-card md-card--filled app-stack">
              <h3 className="md-card__title">佩戴与提示音</h3>
              <div className="md-list">
                {toggle("wear", "佩戴检测")}
                {toggle("prompts", "提示音")}
              </div>
              {report.volume != null && (
                <PromptVolume key={report.token} volume={report.volume} disabled={disabled || !report.prompts}
                  save={(volume) => void request(EDGE2.volume, volume)} />
              )}
            </section>
            <section className="md-card md-card--filled app-stack">
              <h3 className="md-card__title">耳机连接与编码</h3>
              <div className="md-list">
                {toggle("dual", "双设备连接")}
                {toggle("ldac", "LDAC")}
                {toggle("lhdc", "LHDC")}
              </div>
              <p className="md-card__subtitle">切换这些选项可能使耳机重连。重新连接后请刷新状态，实际协商结果见「编码」。</p>
            </section>
          </div>
      )}
    </div>
  );
}
