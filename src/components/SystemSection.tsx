import { useEffect, useState, type CSSProperties } from "react";
import { TX_POWER_AUTO, TX_POWER_MAX } from "../../protocol.mjs";
import type { DeviceController } from "../device/deviceController";
import { OP, type DeviceSnapshot } from "../device/types";
import { Icon } from "./Icon";
import {
  Button,
  Dialog,
  IconButton,
  SegmentedButton,
  StatusChip,
  Switch,
} from "./M3Controls";
import { TemperatureCalibrationSettings } from "./TemperatureCalibrationSettings";

interface SystemSectionProps {
  snapshot: DeviceSnapshot;
  busy: boolean;
  demo: boolean;
  controller: DeviceController;
}

const FLASH_COMMAND =
  "& .\\sdk\\tools\\utils\\make.exe -C sdk -j4 flash_ac792n_USBPods UAC=1";

export function SystemSection({
  snapshot,
  busy,
  demo,
  controller,
}: SystemSectionProps) {
  const { status: d, detail: x } = snapshot;
  const temperatureDeviceId = snapshot.version.temperatureDeviceId;

  const [draggingVolume, setDraggingVolume] = useState<number | null>(null);
  const [upgradeDialogOpen, setUpgradeDialogOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const displayedVolume = draggingVolume ?? d.volume;
  const bootDisabled = busy || d.mode === 3;
  const isSynced = x.saved === x.revision;
  const splitButtons = d.longButton !== 0;

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2200);
    return () => clearTimeout(timer);
  }, [copied]);

  const commitVolume = (nextValue: number) => {
    setDraggingVolume(null);
    void controller.send(
      OP.USB_VOLUME,
      nextValue,
      0,
      false,
      `USB 软件音量已设为 ${nextValue}%`,
    );
  };

  const handleCopyCommand = async () => {
    try {
      await navigator.clipboard.writeText(FLASH_COMMAND);
      setCopied(true);
    } catch {
      // Clipboard API unavailable in restricted context
    }
  };

  const handleConfirmUpgrade = async () => {
    setUpgradeDialogOpen(false);
    try {
      await controller.enterDownloadMode();
    } catch {
      // Error already surfaced via controller notice
    }
  };

  return (
    <div className="app-stack">
      {/* Device Behavior & Audio Settings */}
      <section className="md-card md-card--filled">
        <div className="md-card__header">
          <div>
            <h2 className="md-card__title">设备与交互设置</h2>
            <p className="md-card__subtitle">
              更改会自动写入设备并定时持久化。UAC1 / UAC2 由固件构建选择，采样率与位深请在主机系统声音设置中调整。
            </p>
          </div>
          <StatusChip
            icon={isSynced ? "cloud_done" : "sync"}
            tone={isSynced ? "selected" : "tertiary"}
          >
            {isSynced ? "已保存" : `等待保存 · ${x.saved}/${x.revision}`}
          </StatusChip>
        </div>

        <div className="md-list">
          {/* Connection Mode */}
          <div className="md-list-item" style={{ flexWrap: "wrap" }}>
            <div className="md-list-item__content">
              <div className="md-list-item__headline">连接触发方式</div>
              <div className="md-list-item__supporting">
                选择由按键/上电主动连接，还是在电脑开始播放音频时自动触发连接。
              </div>
            </div>
            <SegmentedButton<number>
              ariaLabel="连接方式"
              value={d.mode}
              disabled={busy}
              options={[
                { value: 1, label: "手动 / 上电连接" },
                { value: 3, label: "开始播放时连接" },
              ]}
              onChange={(nextMode) => {
                void controller.send(
                  OP.CONN_MODE,
                  nextMode,
                  0,
                  false,
                  nextMode === 3
                    ? "已切换为电脑开始播放时自动连接"
                    : "已切换为手动 / 上电连接",
                );
              }}
            />
          </div>

          {/* Boot Auto Connect */}
          <div className="md-list-item">
            <div className="md-list-item__content">
              <div className="md-list-item__headline">上电自动连接默认槽</div>
              <div className="md-list-item__supporting">
                {d.mode === 3
                  ? "当前为「开始播放时连接」模式，此选项暂不适用。"
                  : "设备通电启动后自动回连默认槽中的耳机。"}
              </div>
            </div>
            <Switch
              id="boot-connect-switch"
              label="上电自动连接默认槽"
              checked={d.boot}
              disabled={bootDisabled}
              onChange={(checked) => {
                void controller.send(
                  OP.BOOT_CONNECT,
                  1,
                  checked ? 1 : 0,
                  false,
                  checked ? "已开启上电自动连接" : "已关闭上电自动连接",
                );
              }}
            />
          </div>

          {d.rfSwitch !== null && (
            <div className="md-list-item" style={{ flexWrap: "wrap" }}>
              <div className="md-list-item__content">
                <label className="md-list-item__headline" htmlFor="rf-switch-select">
                  蓝牙天线
                </label>
                <div className="md-list-item__supporting">
                  PA14 控制射频开关。外置天线为低电平，内置天线为高电平。
                </div>
              </div>
              <div className="md-select-wrap" style={{ width: 260, maxWidth: "100%" }}>
                <select
                  id="rf-switch-select"
                  className="md-select"
                  value={d.rfSwitch}
                  disabled={busy || !(x.flags & 64)}
                  onChange={(event) => {
                    const antenna = Number(event.target.value);
                    void controller.send(OP.RF_SWITCH, antenna, 0, true,
                      antenna ? "已切换至内置天线并保存" : "已切换至外置天线并保存",
                    );
                  }}
                >
                  <option value={0}>外置天线</option>
                  <option value={1}>内置天线</option>
                </select>
                <Icon name="expand_more" className="md-select-wrap__chevron" />
              </div>
            </div>
          )}

          {d.txPower !== null && (
            <div className="md-list-item" style={{ flexWrap: "wrap" }}>
              <div className="md-list-item__content">
                <label className="md-list-item__headline" htmlFor="tx-power-select">
                  蓝牙发射功率
                </label>
                <div className="md-list-item__supporting">
                  仅调节发射器到耳机的经典蓝牙链路。档位越低，传输距离可能越短。
                </div>
              </div>
              <div className="md-select-wrap" style={{ width: 260, maxWidth: "100%" }}>
                <select
                  id="tx-power-select"
                  className="md-select"
                  value={d.txPower}
                  disabled={busy || !(x.flags & 64)}
                  onChange={(event) => {
                    const level = Number(event.target.value);
                    void controller.send(OP.TX_POWER, level, 0, true,
                      level === TX_POWER_AUTO ? "蓝牙发射功率已恢复自动调节" : `蓝牙发射功率已设为 ${level} 档`,
                    );
                  }}
                >
                  <option value={TX_POWER_AUTO}>自动（默认）</option>
                  {Array.from({ length: TX_POWER_MAX + 1 }, (_, level) => (
                    <option key={level} value={level}>
                      {level} 档{level === 0 ? "（最低）" : level === TX_POWER_MAX ? "（最高）" : ""}
                    </option>
                  ))}
                </select>
                <Icon name="expand_more" className="md-select-wrap__chevron" />
              </div>
            </div>
          )}

          {/* USB Software Volume */}
          <div className="md-list-item" style={{ flexDirection: "column", alignItems: "stretch" }}>
            <div
              className="app-row"
              style={{ justifyContent: "space-between", width: "100%" }}
            >
              <div>
                <div className="md-list-item__headline">USB 软件音量</div>
                <div className="md-list-item__supporting">
                  在固件 PCM 音频通路中施加软件增益（0% – 100%）。
                </div>
              </div>
              <StatusChip icon="volume_up" tone="primary">
                <span className="md-mono">{displayedVolume}%</span>
              </StatusChip>
            </div>
            <div className="md-slider-wrap" style={{ marginTop: 8 }}>
              <Icon
                name="volume_mute"
                size="sm"
                style={{ color: "var(--md-sys-color-on-surface-variant)" }}
              />
              <input
                id="usb-volume-slider"
                type="range"
                className="md-slider"
                aria-label="USB 软件音量"
                min={0}
                max={100}
                value={displayedVolume}
                disabled={busy}
                style={
                  {
                    "--slider-percent": `${displayedVolume}%`,
                  } as CSSProperties
                }
                onChange={(event) => {
                  setDraggingVolume(Number(event.target.value));
                }}
                onMouseUp={(event) => {
                  commitVolume(Number((event.target as HTMLInputElement).value));
                }}
                onTouchEnd={(event) => {
                  commitVolume(Number((event.target as HTMLInputElement).value));
                }}
                onKeyUp={(event) => {
                  if (
                    event.key === "ArrowLeft" ||
                    event.key === "ArrowRight" ||
                    event.key === "Home" ||
                    event.key === "End"
                  ) {
                    commitVolume(Number((event.target as HTMLInputElement).value));
                  }
                }}
              />
              <Icon
                name="volume_up"
                size="sm"
                style={{ color: "var(--md-sys-color-on-surface-variant)" }}
              />
            </div>
          </div>

          <div className="md-list-item" style={{ flexWrap: "wrap" }}>
            <div className="md-list-item__content">
              <label className="md-list-item__headline" htmlFor="button-mode-select">
                {splitButtons ? "机身按键短按" : "机身按键功能"} (PC09)
              </label>
              <div className="md-list-item__supporting">
                {splitButtons
                  ? "双击仍切换设备槽。断开连接不会删除配对记录。"
                  : "当前固件不支持单独设置长按，未连接时长按进入配对。"}
              </div>
            </div>
            <div className="md-select-wrap" style={{ width: 260, maxWidth: "100%" }}>
              <select
                id="button-mode-select"
                className="md-select"
                value={d.button}
                disabled={busy}
                onChange={(event) => {
                  const nextMode = Number(event.target.value);
                  void controller.send(
                    OP.BUTTON_MODE,
                    nextMode,
                    0,
                    false,
                    splitButtons ? "短按功能已更新" : "机身按键功能已更新",
                  );
                }}
              >
                <option value={1}>{splitButtons ? "音量加" : "短按音量加，长按音量减"}</option>
                <option value={3}>播放 / 暂停</option>
                {splitButtons && <option value={5}>连接 / 断开蓝牙设备</option>}
                <option value={4}>无</option>
              </select>
              <Icon name="expand_more" className="md-select-wrap__chevron" />
            </div>
          </div>
          {splitButtons && (
            <div className="md-list-item" style={{ flexWrap: "wrap" }}>
              <div className="md-list-item__content">
                <label className="md-list-item__headline" htmlFor="long-button-mode-select">
                  机身按键长按 (PC09)
                </label>
                <div className="md-list-item__supporting">
                  {d.longButton === 3
                    ? "无论耳机是否连接，长按都会中断 USB 音频并进入升级模式。"
                    : "长按功能与短按独立设置。"}
                </div>
              </div>
              <div className="md-select-wrap" style={{ width: 260, maxWidth: "100%" }}>
                <select
                  id="long-button-mode-select"
                  className="md-select"
                  value={d.longButton}
                  disabled={busy}
                  onChange={(event) => {
                    void controller.send(
                      OP.LONG_BUTTON_MODE,
                      Number(event.target.value),
                      0,
                      false,
                      "长按功能已更新",
                    );
                  }}
                >
                  <option value={1}>仅未连接时配对</option>
                  <option value={2}>已连接时音量减，否则配对</option>
                  <option value={3}>进入 USB 升级模式</option>
                  <option value={4}>无</option>
                </select>
                <Icon name="expand_more" className="md-select-wrap__chevron" />
              </div>
            </div>
          )}
        </div>

        <div className="app-row" style={{ marginTop: 20 }}>
          <Button
            variant="filled"
            icon="save"
            disabled={busy}
            onClick={() => {
              void controller.send(OP.SAVE, 0, 0, true, "设置已立即保存到设备 Flash");
            }}
          >
            立即保存设置
          </Button>
        </div>
      </section>

      {!demo && (temperatureDeviceId || d.coreTemperatureSensorMv !== null) && (
        <TemperatureCalibrationSettings
          key={temperatureDeviceId}
          mv={d.coreTemperatureSensorMv}
          deviceId={temperatureDeviceId}
        />
      )}

      {/* Firmware Upgrade Card */}
      <section className="md-card md-card--outlined">
        <div className="md-card__header">
          <div>
            <h3 className="md-card__title">固件升级与下载模式</h3>
            <p className="md-card__subtitle">
              进入杰理 USB 下载模式前会先保存当前设置、停止音频并熄灭 WS2812 状态灯。
            </p>
          </div>
          <Button
            variant="danger-tonal"
            icon="system_update_alt"
            disabled={busy}
            onClick={() => setUpgradeDialogOpen(true)}
          >
            进入杰理下载模式
          </Button>
        </div>

        <div className="app-stack" style={{ gap: 10 }}>
          <div className="md-list-item__supporting">
            设备进入下载模式后，在主仓库根目录执行以下 PowerShell 命令进行烧录：
          </div>
          <div className="code-snippet">
            <code>{FLASH_COMMAND}</code>
            <IconButton
              icon={copied ? "check" : "content_copy"}
              label={copied ? "已复制命令" : "复制烧录命令"}
              variant="tonal"
              onClick={() => {
                void handleCopyCommand();
              }}
            />
          </div>
        </div>
      </section>

      {/* M3 Basic Confirmation Dialog */}
      <Dialog
        open={upgradeDialogOpen}
        icon="system_update_alt"
        title="进入杰理下载模式？"
        onClose={() => setUpgradeDialogOpen(false)}
        actions={
          <>
            <Button variant="text" onClick={() => setUpgradeDialogOpen(false)}>
              取消
            </Button>
            <Button
              variant="danger"
              icon="power_settings_new"
              onClick={() => {
                void handleConfirmUpgrade();
              }}
            >
              确认进入下载模式
            </Button>
          </>
        }
      >
        <p style={{ margin: "0 0 8px" }}>
          设备将先保存未写入的设置，随后停止 USB 与蓝牙音频输出、熄灭状态灯，并重启进入杰理 USB 下载模式。
        </p>
        <p style={{ margin: 0 }}>
          进入下载模式后网页配置连接会断开，请使用仓库烧录命令更新固件或重新拔插恢复。
        </p>
      </Dialog>
    </div>
  );
}
