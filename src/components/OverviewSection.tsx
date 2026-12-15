import { codecNames, codecParameters, lhdcRates } from "../../protocol.mjs";
import type { DeviceController } from "../device/deviceController";
import {
  describeConnectionState,
  MEDIA_KEY,
  OP,
  type DeviceSnapshot,
} from "../device/types";
import { Icon } from "./Icon";
import { Button, IconButton, LinearProgress, StatusChip } from "./M3Controls";
import type { NavTab } from "./AppShell";
import { CoreTemperatureTile } from "./CoreTemperatureTile";

interface OverviewSectionProps {
  snapshot: DeviceSnapshot;
  busy: boolean;
  demo: boolean;
  controller: DeviceController;
  onNavigate: (tab: NavTab) => void;
}

function HeadsetBattery({ percent }: { percent: number | null }) {
  if (percent === null) {
    return <StatusChip icon="battery_unknown">电量未上报</StatusChip>;
  }
  const icon = percent === 100 ? "battery_full" : `battery_${Math.floor(percent * 7 / 100)}_bar`;
  return (
    <StatusChip icon={icon} tone={percent <= 20 ? "error" : "default"}>
      耳机电量 {percent}%
    </StatusChip>
  );
}

export function OverviewSection({
  snapshot,
  busy,
  demo,
  controller,
  onNavigate,
}: OverviewSectionProps) {
  const { status: d, detail: x, slots } = snapshot;
  const conn = describeConnectionState(d, x);
  const peerSlot = slots.find((s) => s.valid && s.address === d.peer);
  const peerDisplay = peerSlot?.name || (d.peer !== "00:00:00:00:00:00" ? d.peer : "未选择耳机");
  const params = codecParameters(x);

  const avatarClass =
    conn.tone === "connected"
      ? "connection-hero__avatar connection-hero__avatar--connected"
      : conn.tone === "busy"
        ? "connection-hero__avatar connection-hero__avatar--busy"
        : "connection-hero__avatar";

  const statusChipTone =
    conn.tone === "connected"
      ? "primary"
      : conn.tone === "busy"
        ? "tertiary"
        : conn.tone === "warning"
          ? "error"
          : "default";

  return (
    <div className="app-stack">
      {/* Live Connection Hero Card */}
      <section className="md-card md-card--hero connection-hero">
        <div className="connection-hero__top">
          <div className="connection-hero__identity">
            <div className={avatarClass}>
              <Icon name={conn.icon} size="lg" filled={conn.tone !== "idle"} />
            </div>
            <div>
              <h2 className="connection-hero__name">{peerDisplay}</h2>
              <div className="connection-hero__meta">
                <StatusChip icon={conn.icon} tone={statusChipTone}>
                  {conn.label}
                </StatusChip>
                {d.connected && <HeadsetBattery percent={d.batteryPercent} />}
                <StatusChip icon="looks_one" tone="selected">
                  默认槽 {d.slot}
                </StatusChip>
                {d.peer !== "00:00:00:00:00:00" && (
                  <span className="md-mono">{d.peer}</span>
                )}
              </div>
            </div>
          </div>

          <div className="app-row">
            <Button
              variant="filled"
              icon="bluetooth_connected"
              disabled={busy}
              onClick={() => {
                void controller.send(OP.CONNECT, 0, 0, false, "正在连接当前槽耳机");
              }}
            >
              连接耳机
            </Button>
            <Button
              variant="outlined"
              icon="bluetooth_disabled"
              disabled={busy}
              onClick={() => {
                void controller.send(OP.DISCONNECT, 0, 0, false, "已发送断开耳机指令");
              }}
            >
              断开耳机
            </Button>
          </div>
        </div>

        {(d.connecting || d.scanning) && (
          <LinearProgress
            label={d.scanning ? "正在扫描附近蓝牙音频设备" : "正在建立蓝牙连接"}
          />
        )}

        {/* Audio Path Metrics */}
        <div className="metric-grid">
          <div className="metric-tile">
            <span className="metric-tile__label">实际蓝牙编码</span>
            <span className="metric-tile__value">
              {x.actual ? codecNames[x.actual] : "尚未协商"}
            </span>
            <span className="metric-tile__sub md-mono">
              {x.actual
                ? `${Math.round(x.bitrate / 1000)} kbps`
                : `偏好：${codecNames[x.preference]}`}
            </span>
          </div>

          <div className="metric-tile">
            <span className="metric-tile__label">蓝牙协商音频格式</span>
            <span className="metric-tile__value md-mono">
              {x.actual ? `${(x.rate / 1000).toFixed(x.rate % 1000 === 0 ? 0 : 1)} kHz` : "—"}
            </span>
            <span className="metric-tile__sub">
              {x.actual
                ? `${x.bits} 位 · ${x.nchannels} 声道`
                : "等待 A2DP 媒体通道就绪"}
            </span>
          </div>

          <div className="metric-tile">
            <span className="metric-tile__label">USB 音频输入</span>
            <span className="metric-tile__value md-mono">
              UAC{d.uac}
              {d.usbRate ? ` · ${d.usbRate / 1000} kHz` : ""}
            </span>
            <span className="metric-tile__sub">
              {d.usbBits ? `${d.usbBits} 位 PCM · ` : ""}
              {d.streaming ? "正在播放" : "空闲静音"}
            </span>
          </div>

          <div className="metric-tile">
            <span className="metric-tile__label">USB 软件音量 / 同步</span>
            <span className="metric-tile__value md-mono">{d.volume}%</span>
            <span className="metric-tile__sub">
              {x.saved === x.revision
                ? "设置已持久化"
                : `待保存 (${x.saved}/${x.revision})`}
            </span>
          </div>

          <CoreTemperatureTile
            key={demo ? "demo" : snapshot.version.temperatureDeviceId}
            mv={d.coreTemperatureSensorMv}
            deviceId={snapshot.version.temperatureDeviceId}
            demo={demo}
          />
        </div>

        {/* Media HID Transport Strip */}
        <div className="transport-strip">
          <div className="app-row">
            <IconButton
              icon="skip_previous"
              label="上一曲"
              variant="tonal"
              disabled={busy}
              onClick={() => {
                void controller.send(
                  OP.MEDIA_KEY,
                  MEDIA_KEY.PREV,
                  0,
                  false,
                  "已发送上一曲指令",
                );
              }}
            />
            <IconButton
              icon={d.streaming ? "pause" : "play_arrow"}
              label="播放 / 暂停"
              variant="filled"
              filledIcon
              large
              disabled={busy}
              onClick={() => {
                void controller.send(
                  OP.MEDIA_KEY,
                  MEDIA_KEY.PLAY_PAUSE,
                  0,
                  false,
                  "已发送播放 / 暂停指令",
                );
              }}
            />
            <IconButton
              icon="skip_next"
              label="下一曲"
              variant="tonal"
              disabled={busy}
              onClick={() => {
                void controller.send(
                  OP.MEDIA_KEY,
                  MEDIA_KEY.NEXT,
                  0,
                  false,
                  "已发送下一曲指令",
                );
              }}
            />
            <span className="md-list-item__supporting">
              主机 HID 媒体控制
            </span>
          </div>

          <div className="app-row">
            <Button
              variant="text"
              icon="graphic_eq"
              compact
              onClick={() => onNavigate("audio")}
            >
              编码设置
              {x.lhdcRate ? ` (${lhdcRates[x.lhdcRate]}k)` : ""}
            </Button>
            <Button
              variant="text"
              icon="devices"
              compact
              onClick={() => onNavigate("devices")}
            >
              管理设备槽
            </Button>
          </div>
        </div>
      </section>

      {/* Quick Device Slots Overview */}
      <section className="md-card md-card--filled">
        <div className="md-card__header">
          <div>
            <h3 className="md-card__title">快速切换设备槽</h3>
            <p className="md-card__subtitle">
              轻点即可切换并连接已配对耳机，完整扫描与配对可在「设备」页面操作。
            </p>
          </div>
          <Button
            variant="tonal"
            compact
            icon="swap_horiz"
            disabled={busy}
            onClick={() => {
              void controller.send(OP.SWAP_SLOTS, 0, 0, false, "已交换两个设备槽");
            }}
          >
            交换槽位
          </Button>
        </div>

        <div className="app-grid-2">
          {slots.map((entry) => {
            const isDefault = entry.slot === d.slot;
            const isActivePeer = entry.valid && d.connected && entry.address === d.peer;
            return (
              <div
                key={entry.slot}
                className={`slot-card ${isDefault ? "slot-card--default" : ""}`}
              >
                <div className="slot-card__top">
                  <div>
                    <div className="slot-card__name">
                      槽 {entry.slot} · {entry.valid ? entry.name || entry.address : "空槽位"}
                    </div>
                    <div className="slot-card__addr md-mono">
                      {entry.valid ? entry.address : "尚未绑定耳机"}
                    </div>
                  </div>
                  {isActivePeer ? (
                    <StatusChip icon="headphones" tone="primary">
                      已连接
                    </StatusChip>
                  ) : isDefault ? (
                    <StatusChip tone="selected">默认</StatusChip>
                  ) : null}
                </div>
                <div className="app-row">
                  <Button
                    variant={isDefault ? "filled" : "tonal"}
                    compact
                    icon="bluetooth_connected"
                    disabled={busy || !entry.valid}
                    onClick={() => {
                      void controller.send(
                        OP.CONNECT_SLOT,
                        entry.slot,
                        0,
                        false,
                        `正在连接槽 ${entry.slot}`,
                      );
                    }}
                  >
                    连接此槽
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Live Telemetry & Diagnostics */}
      <section className="md-card md-card--outlined">
        <div className="md-card__header">
          <div>
            <h3 className="md-card__title">实时传输诊断</h3>
            <p className="md-card__subtitle">
              {params || "当前尚无编码帧参数（耳机进入媒体流后显示）"}
            </p>
          </div>
          <StatusChip icon={x.encrypted ? "lock" : "lock_open"} tone={x.encrypted ? "selected" : "default"}>
            {x.encrypted ? "ACL 已加密" : "未加密 / 空闲"}
          </StatusChip>
        </div>

        <div className="telemetry-grid">
          <div className="telemetry-cell">
            <div className="telemetry-cell__k">发送包 (packets)</div>
            <div className="telemetry-cell__v md-mono">{x.packets}</div>
          </div>
          <div className="telemetry-cell">
            <div className="telemetry-cell__k">发送阻塞 (busy)</div>
            <div className="telemetry-cell__v md-mono">{x.busy}</div>
          </div>
          <div className="telemetry-cell">
            <div className="telemetry-cell__k">溢出字节 (overflow)</div>
            <div className="telemetry-cell__v md-mono">{x.overflow}</div>
          </div>
          <div className="telemetry-cell">
            <div className="telemetry-cell__k">流代数 (generation)</div>
            <div className="telemetry-cell__v md-mono">{x.generation}</div>
          </div>
          <div className="telemetry-cell">
            <div className="telemetry-cell__k">通道掩码 (channels)</div>
            <div className="telemetry-cell__v md-mono">
              0x{x.channels.toString(16)}
            </div>
          </div>
          <div className="telemetry-cell">
            <div className="telemetry-cell__k">SDK 返回 (native)</div>
            <div className="telemetry-cell__v md-mono">{x.nativeResult}</div>
          </div>
          <div className="telemetry-cell">
            <div className="telemetry-cell__k">A2DP 尝试次数</div>
            <div className="telemetry-cell__v md-mono">{x.attempts}</div>
          </div>
          <div className="telemetry-cell">
            <div className="telemetry-cell__k">命令队列深度</div>
            <div className="telemetry-cell__v md-mono">{x.queued}</div>
          </div>
        </div>
      </section>
    </div>
  );
}
