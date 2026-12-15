import type { DeviceState } from "../device/types";
import { Icon } from "./Icon";
import { Button, LinearProgress } from "./M3Controls";

interface DisconnectedViewProps {
  state: DeviceState;
  edge2?: boolean;
  equalizer?: boolean;
  onConnectHid: () => void;
  onConnectUsb: () => void;
  onStartDemo: () => void;
}

export function DisconnectedView({
  state,
  edge2,
  equalizer,
  onConnectHid,
  onConnectUsb,
  onStartDemo,
}: DisconnectedViewProps) {
  const browserUnsupported = !state.hasHid && !state.hasUsb;

  return (
    <div className="welcome-stage">
      {state.isFileProtocol && (
        <div className="md-banner md-banner--error" role="alert">
          <Icon name="error" filled />
          <div>
            <strong>无法通过 file:// 协议直接运行</strong>
            <div>
              请在仓库根目录运行{" "}
              <span className="md-mono">pnpm --dir sdk/apps/USBPods/web dev</span>{" "}
              或启动本地静态服务后打开{" "}
              <span className="md-mono">http://localhost:8765</span>。
            </div>
          </div>
        </div>
      )}

      {!state.isFileProtocol && browserUnsupported && (
        <div className="md-banner md-banner--error" role="alert">
          <Icon name="warning" filled />
          <div>
            <strong>当前浏览器环境不可用 WebHID / WebUSB</strong>
            <div>
              请使用桌面版 Chrome 或 Edge，并通过{" "}
              <span className="md-mono">localhost</span> 或{" "}
              <span className="md-mono">HTTPS</span> 打开配置页面。
            </div>
          </div>
        </div>
      )}

      <section className="welcome-hero">
        <div className="welcome-hero__emblem">
          <Icon name={edge2 ? "headphones" : "bluetooth_audio"} size="lg" filled />
        </div>

        <div>
          <h2 className="welcome-hero__title">{equalizer ? "通用调音" : edge2 ? "MOONDROP EDGE 2" : "连接 USBPods AC7925BE"}</h2>
          <p className="welcome-hero__desc">
            {equalizer
              ? "连接 USBPods 即可编辑十段均衡器，保存和加载调音预设。"
              : edge2
              ? "请将耳机连接到 USBPods，再通过 WebHID 或 WebUSB 调整均衡器、管理调音预设和切换降噪模式。"
              : "通过 WebHID 或 WebUSB 实时配置蓝牙耳机槽位、LDAC / LHDC V5 / SBC 编码偏好、USB 软件音量与硬件按键。配置过程中 USB 音频输出可持续正常播放。"}
          </p>
        </div>

        {state.attaching && <LinearProgress label="正在连接配置设备" />}

        <div className="app-row">
          <Button
            variant="filled"
            icon="usb"
            disabled={state.attaching || !state.hasHid || state.isFileProtocol}
            onClick={onConnectHid}
          >
            连接配置设备 · WebHID
          </Button>
          <Button
            variant="tonal"
            icon="cable"
            disabled={state.attaching || !state.hasUsb || state.isFileProtocol}
            onClick={onConnectUsb}
          >
            使用 WebUSB 连接
          </Button>
          <Button
            variant="text"
            icon="science"
            disabled={state.attaching}
            onClick={onStartDemo}
          >
            离线演示预览
          </Button>
        </div>

        <div className="welcome-features">
          <div className="welcome-feature">
            <Icon
              name="devices"
              style={{ color: "var(--md-sys-color-primary)" }}
            />
            <div className="welcome-feature__title">双设备槽管理</div>
            <div className="welcome-feature__text">
              扫描附近音频设备、切换或交换槽位，并随时清除配对记录。
            </div>
          </div>

          <div className="welcome-feature">
            <Icon
              name="high_quality"
              style={{ color: "var(--md-sys-color-primary)" }}
            />
            <div className="welcome-feature__title">LDAC、LHDC V5 与 SBC</div>
            <div className="welcome-feature__text">
              独立显示偏好、本次协商与实际码率，支持最高 1000 kbps 目标码率。
            </div>
          </div>

          <div className="welcome-feature">
            <Icon
              name="tune"
              style={{ color: "var(--md-sys-color-primary)" }}
            />
            <div className="welcome-feature__title">实时诊断与固件升级</div>
            <div className="welcome-feature__text">
              监控 UAC1 / UAC2 输入格式、丢包计数，并一键进入杰理下载模式。
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
