import type { DeviceController } from "../device/deviceController";
import { OP, type DeviceSnapshot } from "../device/types";
import { Icon } from "./Icon";
import {
  Button,
  LinearProgress,
  SegmentedButton,
  StatusChip,
} from "./M3Controls";

interface DevicesSectionProps {
  snapshot: DeviceSnapshot;
  busy: boolean;
  controller: DeviceController;
}

function rssiMeta(rssi: number): { label: string; icon: string } {
  if (rssi >= -55) return { label: "信号强", icon: "signal_cellular_alt" };
  if (rssi >= -72) return { label: "信号中等", icon: "signal_cellular_alt_2_bar" };
  return { label: "信号较弱", icon: "signal_cellular_alt_1_bar" };
}

export function DevicesSection({
  snapshot,
  busy,
  controller,
}: DevicesSectionProps) {
  const { status: d, slots, scan } = snapshot;

  return (
    <div className="app-stack">
      {/* Device Slots Management */}
      <section className="md-card md-card--filled">
        <div className="md-card__header">
          <div>
            <h2 className="md-card__title">蓝牙设备槽</h2>
            <p className="md-card__subtitle">
              设备可保存两个蓝牙音频槽位；新配对的耳机将写入当前选中的默认槽。
            </p>
          </div>
          <Button
            variant="outlined"
            compact
            icon="swap_horiz"
            disabled={busy}
            onClick={() => {
              void controller.send(OP.SWAP_SLOTS, 0, 0, false, "已交换设备槽 1 与槽 2");
            }}
          >
            交换设备槽
          </Button>
        </div>

        <div className="app-row" style={{ marginBottom: 18 }}>
          <span className="md-field__label">当前默认槽</span>
          <SegmentedButton<number>
            ariaLabel="默认设备槽"
            value={d.slot}
            disabled={busy}
            options={[
              { value: 1, label: "槽 1" },
              { value: 2, label: "槽 2" },
            ]}
            onChange={(slotValue) => {
              void controller.send(
                OP.SELECT_SLOT,
                slotValue,
                0,
                false,
                `已将槽 ${slotValue} 设为默认槽`,
              );
            }}
          />
        </div>

        <div className="app-grid-2">
          {slots.map((entry) => {
            const isDefault = entry.slot === d.slot;
            const isConnected = entry.valid && d.connected && entry.address === d.peer;
            return (
              <div
                key={entry.slot}
                className={`slot-card ${isDefault ? "slot-card--default" : ""}`}
              >
                <div className="slot-card__top">
                  <div>
                    <div className="slot-card__name">
                      槽 {entry.slot} · {entry.valid ? entry.name || entry.address : "空"}
                    </div>
                    <div className="slot-card__addr md-mono">
                      {entry.valid ? entry.address : "未保存蓝牙地址"}
                    </div>
                  </div>
                  <div className="app-row">
                    {isDefault && <StatusChip tone="selected">默认槽</StatusChip>}
                    {isConnected && (
                      <StatusChip icon="headphones" tone="primary">
                        已连接
                      </StatusChip>
                    )}
                  </div>
                </div>

                <div className="app-row">
                  <Button
                    variant="filled"
                    compact
                    icon="bluetooth_connected"
                    disabled={busy}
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
                    连接
                  </Button>
                  <Button
                    variant="danger-tonal"
                    compact
                    icon="delete_outline"
                    disabled={busy}
                    onClick={() => {
                      void controller.send(
                        OP.CLEAR_SLOT,
                        entry.slot,
                        0,
                        false,
                        `已清除槽 ${entry.slot} 及对应配对密钥`,
                      );
                    }}
                  >
                    清除此槽
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Bluetooth Inquiry Scanner */}
      <section className="md-card md-card--filled">
        <div className="md-card__header">
          <div>
            <h2 className="md-card__title">扫描与配对新耳机</h2>
            <p className="md-card__subtitle">
              扫描前请先断开当前耳机，并将目标耳机置于配对模式；单次最多列出 4 个音频设备。
            </p>
          </div>
          {d.scanning && (
            <StatusChip icon="radar" tone="tertiary">
              扫描中
            </StatusChip>
          )}
        </div>

        <div className="app-row" style={{ marginBottom: 16 }}>
          <Button
            variant="filled"
            icon="bluetooth_searching"
            disabled={busy}
            onClick={() => {
              void controller.startScan();
            }}
          >
            扫描耳机
          </Button>
          <Button
            variant="tonal"
            icon="auto_fix_high"
            disabled={busy}
            onClick={() => {
              void controller.send(
                OP.AUTO_PAIR,
                0,
                0,
                false,
                "已启动自动配对首个音频设备",
              );
            }}
          >
            自动配对第一个音频设备
          </Button>
          {d.connected && (
            <Button
              variant="outlined"
              icon="bluetooth_disabled"
              disabled={busy}
              onClick={() => {
                void controller.send(OP.DISCONNECT, 0, 0, false, "已断开当前耳机");
              }}
            >
              先断开当前耳机
            </Button>
          )}
        </div>

        {d.scanning && <LinearProgress label="正在扫描附近蓝牙音频设备" />}

        {scan.length === 0 ? (
          <div className="md-banner md-banner--info" style={{ marginTop: 12 }}>
            <Icon name="info" />
            <div>
              {d.scanning
                ? "正在搜索附近处于可发现状态的蓝牙音频设备，结果将自动刷新…"
                : "尚无扫描结果。将耳机进入配对模式后点击「扫描耳机」。"}
            </div>
          </div>
        ) : (
          <div className="md-list" style={{ marginTop: 12 }}>
            {scan.map((entry) => {
              const signal = rssiMeta(entry.rssi);
              return (
                <div key={`${entry.index}-${entry.address}`} className="md-list-item">
                  <div className="md-list-item__leading">
                    <Icon name="headphones" />
                  </div>
                  <div className="md-list-item__content">
                    <div className="md-list-item__headline">
                      {entry.name || entry.address}
                    </div>
                    <div className="md-list-item__supporting app-row" style={{ gap: 12 }}>
                      <span className="md-mono">{entry.address}</span>
                      <span className="app-row" style={{ gap: 4 }}>
                        <Icon name={signal.icon} size="sm" />
                        <span className="md-mono">{entry.rssi} dBm</span>
                        <span>· {signal.label}</span>
                      </span>
                    </div>
                  </div>
                  <Button
                    variant="tonal"
                    compact
                    icon="add_link"
                    disabled={busy}
                    onClick={() => {
                      void controller.send(
                        OP.PAIR_SCAN_RESULT,
                        entry.index,
                        0,
                        false,
                        `正在将 ${entry.name || entry.address} 配对到槽 ${d.slot}`,
                      );
                    }}
                  >
                    配对到默认槽 ({d.slot})
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
