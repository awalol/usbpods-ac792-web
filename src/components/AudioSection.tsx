import {
  codecNames,
  LHDC_RATE_OP,
  lhdcRates,
  reasons,
} from "../../protocol.mjs";
import type { DeviceController } from "../device/deviceController";
import { OP, type DeviceSnapshot } from "../device/types";
import { Icon } from "./Icon";
import { SegmentedButton, StatusChip } from "./M3Controls";

interface AudioSectionProps {
  snapshot: DeviceSnapshot;
  busy: boolean;
  controller: DeviceController;
}

export function AudioSection({
  snapshot,
  busy,
  controller,
}: AudioSectionProps) {
  const { detail: x } = snapshot;

  const lhdcSupported = Boolean(x.supported & (1 << 5));
  const showLhdcRate = lhdcSupported && x.lhdcRate > 0;
  const availableLhdcRates = Object.entries(lhdcRates)
    .map(([id, kbps]) => ({ id: Number(id), kbps }))
    .filter((entry) => entry.id <= x.lhdcMaxRate);

  const fallbackReason = x.fallback
    ? x.supported & (1 << x.negotiationPreference)
      ? "耳机未协商所选编码"
      : reasons[x.negotiationPreference]
    : "";

  const pendingReconnect = x.preference !== x.negotiationPreference;

  return (
    <div className="app-stack">
      {/* Codec Preference & LHDC V5 Target Bitrate */}
      <section className="md-card md-card--filled">
        <div className="md-card__header">
          <div>
            <h2 className="md-card__title">音频编码偏好</h2>
            <p className="md-card__subtitle">
              偏好与实际协商结果独立展示；固件不支持的编码不会向耳机声明。
            </p>
          </div>
          <StatusChip
            icon="graphic_eq"
            tone={x.actual ? "primary" : "default"}
          >
            实际：{x.actual ? codecNames[x.actual] : "尚未协商"}
          </StatusChip>
        </div>

        <div className="app-stack">
          <div className="md-field">
            <label htmlFor="codec-select" className="md-field__label">
              用户首选音频编码
            </label>
            <div className="md-select-wrap">
              <select
                id="codec-select"
                className="md-select"
                value={x.preference}
                disabled={busy}
                onChange={(event) => {
                  const nextCodec = Number(event.target.value);
                  void controller.send(
                    OP.CODEC_PREF,
                    nextCodec,
                    0,
                    false,
                    `编码偏好已设为 ${codecNames[nextCodec]}`,
                  );
                }}
              >
                <option value={0}>自动 · SBC 回退</option>
                {[1, 2, 3, 4, 5].map((id) => {
                  const supported = Boolean(x.supported & (1 << id));
                  return (
                    <option key={id} value={id} disabled={!supported}>
                      {codecNames[id]}
                      {supported ? "" : "（当前固件不支持）"}
                    </option>
                  );
                })}
              </select>
              <Icon name="expand_more" className="md-select-wrap__chevron" />
            </div>
          </div>

          {showLhdcRate && (
            <div className="md-field">
              <span className="md-field__label">LHDC V5 目标码率</span>
              <SegmentedButton<number>
                ariaLabel="LHDC V5 目标码率"
                value={x.lhdcRate}
                disabled={busy}
                options={availableLhdcRates.map(({ id, kbps }) => ({
                  value: id,
                  label: `${kbps} kbps${id === 1 ? " · 默认" : ""}`,
                }))}
                onChange={(nextRateId) => {
                  void controller
                    .send(
                      LHDC_RATE_OP,
                      nextRateId,
                      0,
                      true,
                      `LHDC V5 目标码率已保存为 ${lhdcRates[nextRateId]} kbps`,
                    )
                    .catch(() => {
                      void controller.poll();
                    });
                }}
              />
              <span className="md-list-item__supporting">
                使用支持自动重连的固件时，更改目标码率会短暂中断当前 LHDC V5 连接并重连耳机；SBC 连接不受影响。实际码率可在「概览」查看。
              </span>
            </div>
          )}

          {/* Negotiation Summary Banner */}
          <div
            className={`md-banner ${
              x.fallback
                ? "md-banner--error"
                : pendingReconnect
                  ? "md-banner--tertiary"
                  : "md-banner--info"
            }`}
          >
            <Icon
              name={
                x.fallback
                  ? "warning"
                  : pendingReconnect
                    ? "info"
                    : "check_circle"
              }
              filled
            />
            <div>
              <div>
                <strong>保存偏好：</strong>
                {codecNames[x.preference]} · <strong>本次协商偏好：</strong>
                {codecNames[x.negotiationPreference]} · <strong>实际：</strong>
                {x.actual ? codecNames[x.actual] : "尚未协商"}
                {x.lhdcRate > 0 && (
                  <>
                    {" "}
                    · <strong>已设 LHDC 目标：</strong>
                    <span className="md-mono">{lhdcRates[x.lhdcRate]} kbps</span>
                  </>
                )}
              </div>
              {fallbackReason && (
                <div style={{ marginTop: 4 }}>回退原因：{fallbackReason}</div>
              )}
              {pendingReconnect && (
                <div style={{ marginTop: 4 }}>
                  新偏好已记录，将在下次重新连接耳机时生效。
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Firmware Codec Support Matrix */}
      <section className="md-card md-card--outlined">
        <div className="md-card__header">
          <div>
            <h3 className="md-card__title">固件发送支持矩阵</h3>
            <p className="md-card__subtitle">
              实时读取自固件能力位图（<span className="md-mono">0x{x.supported.toString(16)}</span>）。
            </p>
          </div>
        </div>

        <div className="md-table-wrap">
          <table className="md-table">
            <thead>
              <tr>
                <th>音频协议</th>
                <th>固件发送支持</th>
                <th>说明 / 原因</th>
              </tr>
            </thead>
            <tbody>
              {[1, 2, 3, 4, 5].map((id) => {
                const supported = Boolean(x.supported & (1 << id));
                return (
                  <tr key={id}>
                    <td>
                      <strong>{codecNames[id]}</strong>
                    </td>
                    <td>
                      <StatusChip
                        icon={supported ? "check_circle" : "block"}
                        tone={supported ? "primary" : "default"}
                      >
                        {supported ? "支持" : "不可用"}
                      </StatusChip>
                    </td>
                    <td>{supported ? "按最终协商参数编码" : reasons[id]}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
