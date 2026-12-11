import {
  codecNames,
  LHDC_RATE_OP,
  lhdcRates,
  LDAC_MODE_OP,
  LDAC_QUALITY_OP,
  ldacRateProfiles,
  ldacBitrateKbps,
  LHDC_MODE_OP,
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
  const s = snapshot.status;
  const ldacRate = x.actual === 3 ? x.rate : s.usbRate || 48000;
  const ldacProfilesAscending = [...ldacRateProfiles].sort(
    (a, b) => ldacBitrateKbps(a.quality, ldacRate) - ldacBitrateKbps(b.quality, ldacRate),
  );

  const currentCodec = x.preference || x.actual;
  const availableLhdcRates = Object.entries(lhdcRates)
    .map(([id, kbps]) => ({ id: Number(id), kbps }))
    .filter((entry) => entry.id <= x.lhdcMaxRate);
  const codecControls = [
    {
      codec: 5,
      mode: s.lhdcMode,
      modeOp: LHDC_MODE_OP,
      backendMask: s.lhdcBackendMask,
      activeMode: s.lhdcActiveMode,
      hardwareDefault: Boolean(s.lhdcBackendMask & 2),
      rate: x.lhdcRate,
      rateOp: LHDC_RATE_OP,
      rateOptions: x.lhdcRate > 0
        ? availableLhdcRates.map(({ id, kbps }) => ({
            value: id,
            label: `${kbps} kbps${kbps === 400 ? " · 默认" : ""}`,
          }))
        : [],
    },
    {
      codec: 3,
      mode: s.ldacMode,
      modeOp: LDAC_MODE_OP,
      backendMask: s.ldacBackendMask,
      activeMode: s.ldacActiveMode,
      hardwareDefault: Boolean(s.ldacBackendMask & 2),
      rate: s.ldacQuality,
      rateOp: LDAC_QUALITY_OP,
      rateOptions: s.ldacBackendMask > 0
        ? ldacProfilesAscending.map(({ quality, name }) => ({
            value: quality,
            label: `${ldacBitrateKbps(quality, ldacRate)} kbps · ${name}${quality === 0 ? " · 默认" : ""}`,
          }))
        : [],
    },
  ].filter(({ codec, backendMask, rateOptions }) =>
    Boolean(x.supported & (1 << codec)) &&
    (currentCodec === 0 || currentCodec === codec) &&
    (backendMask > 0 || rateOptions.length > 0),
  );

  const fallbackReason = x.fallback
    ? x.supported & (1 << x.negotiationPreference)
      ? "耳机未协商所选编码"
      : reasons[x.negotiationPreference]
    : "";

  const pendingReconnect = x.preference !== x.negotiationPreference;

  return (
    <div className="app-stack">
      {/* Codec preference and settings for the current codec */}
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

          {codecControls.map((config) => (
            <section
              key={config.codec}
              className="app-stack"
              aria-labelledby={`codec-settings-${config.codec}`}
            >
              <h3 id={`codec-settings-${config.codec}`} className="md-card__title">
                {codecNames[config.codec]} 编码设置
              </h3>
              {config.backendMask > 0 && (
                <div className="md-field">
                  <span className="md-field__label">编码模式</span>
                  <SegmentedButton<number>
                    ariaLabel={`${codecNames[config.codec]} 编码模式`}
                    value={config.mode}
                    disabled={busy}
                    options={[
                      { value: 0, label: `软件编码${config.hardwareDefault ? "" : " · 默认"}` },
                      ...(config.backendMask & 2
                        ? [{ value: 1, label: `硬件 FFT 优化${config.hardwareDefault ? " · 默认" : ""}` }]
                        : []),
                    ]}
                    onChange={(value) => {
                      void controller.send(config.modeOp, value, 0, true,
                        `${codecNames[config.codec]} 编码模式已保存`)
                        .catch(() => { void controller.poll(); });
                    }}
                  />
                  <span className="md-list-item__supporting">
                    硬件 FFT 校验失败时自动使用软件编码。
                    {x.actual === config.codec && config.activeMode > 0 &&
                      ` 当前实际后端：${config.activeMode === 2 ? "硬件 FFT" : "软件"}。`}
                  </span>
                </div>
              )}
              {config.rateOptions.length > 0 && (
                <div className="md-field">
                  <span className="md-field__label">目标码率</span>
                  <SegmentedButton<number>
                    ariaLabel={`${codecNames[config.codec]} 目标码率`}
                    value={config.rate}
                    disabled={busy}
                    options={config.rateOptions}
                    onChange={(value) => {
                      void controller.send(config.rateOp, value, 0, true,
                        `${codecNames[config.codec]} 目标码率已保存为 ${config.rateOptions.find((option) => option.value === value)?.label}`)
                        .catch(() => { void controller.poll(); });
                    }}
                  />
                </div>
              )}
              <span className="md-list-item__supporting">
                {config.codec === 3 && `码率选项按 ${ldacRate / 1000} kHz 显示。`}
                使用支持自动重连的固件时，更改模式或码率会短暂断开当前 {codecNames[config.codec]} 连接并重连耳机。
                实际协商参数见「概览」。
              </span>
              {config.codec === 3 && (
                <div className="md-table-wrap">
                  <table className="md-table" aria-label="LDAC 码率与采样率对应参数">
                    <thead>
                      <tr><th>档位</th><th>44.1 kHz</th><th>48 / 96 kHz</th></tr>
                    </thead>
                    <tbody>
                      {ldacProfilesAscending.map(({ quality, name, rate44, rate48 }) => (
                        <tr key={quality}>
                          <td>{name}{quality === 0 ? " · 默认" : ""}</td>
                          <td>{rate44} kbps</td>
                          <td>{rate48} kbps</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ))}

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
