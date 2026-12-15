import { useEffect, useState, type CSSProperties } from "react";
import { EQ_USER, validCurve, validEqualizer, type Edge2Tuning, type EqBand, type EqCurve, type EqualizerReport } from "../../protocol.mjs";
import type { DeviceController } from "../device/deviceController";
import { loadPresets, updatePresets, type LocalPreset } from "../device/eqPresets";
import { EDGE2, OP } from "../device/types";
import { Button, Dialog } from "./M3Controls";
import { EqGraph } from "./EqGraph";

const presetLabel = (id: number) => id === EQ_USER ? "自定义 PEQ" : `耳机预设 ${id}`;
const filterLabels = [
  "默认 (0)", "一阶低通", "一阶高通", "一阶全通", "一阶低架", "一阶高架", "一阶倾斜",
  "二阶低通", "二阶高通", "二阶全通", "二阶低架", "二阶高架", "二阶倾斜", "参数均衡",
];

function NumericField({ label, value, min, max, onChange }: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
}) {
  return (
    <input type="number" aria-label={label} min={min} max={max} step="any"
      value={Number.isFinite(value) ? Number(value.toFixed(5)) : ""}
      onChange={event => onChange(event.target.valueAsNumber)} />
  );
}

function CurveEditor({ curve, general, rate, busy, change }: {
  curve: EqCurve;
  general: boolean;
  rate: number;
  busy: boolean;
  change: (curve: EqCurve) => void;
}) {
  const filters = general ? ["峰值", "低架", "高架"] : filterLabels;
  const [active, setActive] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const selected = Math.min(active, curve.bands.length - 1);
  function patchBand(index: number, patch: Partial<EqBand>) {
    const bands = curve.bands.map((band, i) => i === index ? { ...band, ...patch } : band);
    change({ ...curve, bands });
  }
  return (
    <>
      <div className="app-row">
        <label className="app-row">
          前级增益 (dB)
          <NumericField label="前级增益 (dB)" min={-24} max={12} value={curve.preamp}
            onChange={preamp => change({ ...curve, preamp })} />
        </label>
        <Button variant="text" icon="restart_alt" onClick={() => change({
          preamp: 0, bands: curve.bands.map(band => ({ ...band, gain: 0 })),
        })}>增益归零</Button>
      </div>
      <EqGraph curve={curve} general={general} rate={rate} disabled={busy} selected={selected}
        select={setActive} patch={patchBand} />
      <div className="app-row eq-title">
        <select aria-label="选择频段" value={selected} onChange={event => setActive(Number(event.target.value))}>
          {curve.bands.map((band, i) => (
            <option key={i} value={i}>第 {i + 1} 段 · {Number.isFinite(band.frequency) ? band.frequency : "—"} Hz</option>
          ))}
        </select>
        <Button variant="text" icon={showAll ? "expand_less" : "expand_more"}
          onClick={() => setShowAll(!showAll)}>{showAll ? "仅当前频段" : "全部频段"}</Button>
      </div>
      <div className="eq-bands">
        <div className="eq-band eq-band--head" aria-hidden="true">
          <span>频率 (Hz)</span><span>Q 值</span><span>滤波器</span><span>增益 (dB)</span>
        </div>
        {curve.bands.map((band, i) => {
          if (!showAll && i !== selected) return null;
          const label = `第 ${i + 1} 段`;
          const gain = Number.isFinite(band.gain) ? band.gain : 0;
          return (
            <div className={`eq-band ${showAll && i === selected ? "eq-band-active" : ""}`}
              key={i} role="group" aria-label={label} onFocus={() => setActive(i)}>
              <NumericField label={`${label}频率 (Hz)`} min={20} max={20000} value={band.frequency}
                onChange={frequency => patchBand(i, { frequency })} />
              <NumericField label={`${label} Q 值`} min={general ? 0.1 : 1 / 4096} max={general ? 10 : 65535 / 4096} value={band.q}
                onChange={q => patchBand(i, { q })} />
              <select aria-label={`${label}滤波器`} value={band.type}
                onChange={event => patchBand(i, { type: Number(event.target.value) })}>
                {filters.map((text, type) => <option value={type} key={type}>{text}</option>)}
              </select>
              <div className="eq-gain">
                <input type="range" className="md-slider" min={-12} max={12} step={0.1}
                  aria-label={`${label}增益滑块`} value={gain}
                  style={{ "--slider-percent": `${(gain + 12) / 24 * 100}%` } as CSSProperties}
                  onChange={event => patchBand(i, { gain: event.target.valueAsNumber })} />
                <NumericField label={`${label}增益 (dB)`} min={-12} max={12} value={band.gain}
                  onChange={value => patchBand(i, { gain: value })} />
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

interface Props {
  controller: DeviceController;
  tuning?: Edge2Tuning;
  equalizer?: EqualizerReport;
  sampleRate?: number;
  busy: boolean;
}

export function TuningPanel({ controller, tuning, equalizer, busy, sampleRate }: Props) {
  const target = equalizer ? "equalizer" : "edge2";
  const applyLabel = equalizer ? "应用并启用 EQ" : "应用到耳机";
  const [draft, setDraft] = useState<EqCurve | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [presets, setPresets] = useState<LocalPreset[]>([]);
  const [name, setName] = useState("");
  const [savedName, setSavedName] = useState("");
  const [dialog, setDialog] = useState<"save" | "delete" | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [storageError, setStorageError] = useState("");
  const id = equalizer ? EQ_USER : selected ?? tuning?.active;
  const curve = draft ?? equalizer?.curve ?? tuning?.curve;
  const custom = id === EQ_USER;
  const editable = equalizer ? validEqualizer(curve)
    : validCurve(curve) && curve.bands.length === tuning?.curve?.bands.length;
  const dirty = selected !== null || draft !== null;
  const cannotApply = equalizer ? !editable || (!dirty && equalizer.enabled)
    : (custom && draft !== null && !editable) || (!dirty && tuning?.active === id);
  const saved = presets.find(item => item.name === savedName);
  const label = name.trim();

  useEffect(() => {
    try {
      setPresets(loadPresets(target));
    } catch {
      setStorageError("无法读取此浏览器中的预设，请检查网站存储。");
    }
  }, [target]);

  async function run(action: number, value = 0, upload?: EqCurve) {
    setError("");
    setMessage("");
    try {
      const op = equalizer ? OP.EQUALIZER : OP.EDGE2;
      const confirmation = equalizer ? "已启用并保存到 USBPods" : "";
      await controller.send(op, action, value, !!equalizer, confirmation, upload);
      setSelected(null);
      setDraft(null);
      setMessage(!equalizer && action !== EDGE2.eqRead ? "已回读确认耳机调音" : "");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  useEffect(() => {
    if (target === "equalizer") return;
    const timer = window.setTimeout(() => void run(EDGE2.eqRead), 0);
    return () => window.clearTimeout(timer);
  }, [controller, target]);

  function load() {
    if (!saved) return;
    if (!equalizer && (!tuning?.presets.includes(saved.id) ||
        (saved.curve && saved.curve.bands.length !== tuning.curve?.bands.length))) {
      setError("预设与当前耳机的调音段数或模式不匹配");
      return;
    }
    setError("");
    setSelected(saved.id);
    setDraft(saved.curve);
    setMessage(`已加载「${saved.name}」，点击「${applyLabel}」生效`);
  }

  function persist() {
    if (id == null) return;
    const deleting = dialog === "delete";
    const key = deleting ? savedName : label;
    try {
      const next = updatePresets(key, deleting ? null : { name: key, id, curve: custom ? curve ?? null : null }, target);
      setPresets(next);
      setSavedName(deleting ? "" : key);
      setStorageError("");
      setMessage(deleting ? `已删除「${key}」` : `已在此浏览器保存「${key}」`);
    } catch {
      setStorageError("预设保存失败，请检查网站存储或可用空间。");
    }
    setDialog(null);
  }

  return (
    <section className="md-card md-card--filled edge2-eq app-stack" aria-label="调音设置">
      <div className="app-row eq-title">
        <div>
          <h3 className="md-card__title">{equalizer ? "十段参数均衡器" : "调音设置"}</h3>
          {tuning && <p className="md-card__subtitle">上次读取 · {presetLabel(tuning.active)}</p>}
        </div>
        {!equalizer && <Button variant="text" icon="sync" disabled={busy} onClick={() => void run(EDGE2.eqRead)}>
          {dirty ? "放弃编辑并重读" : "读取调音"}
        </Button>}
      </div>
      {(tuning || equalizer) && (
        <fieldset className="app-stack" disabled={busy}>
          <div className="app-row">
            {tuning && <label className="md-field">耳机调音
              <select value={id} onChange={event => {
                setSelected(Number(event.target.value));
                setMessage("");
              }}>
                {tuning.presets.map(preset => <option key={preset} value={preset}>{presetLabel(preset)}</option>)}
              </select>
            </label>}
            <label className="md-field">本地预设
              <select value={savedName} onChange={event => setSavedName(event.target.value)}>
                <option value="">{presets.length ? "选择预设" : "暂无预设"}</option>
                {presets.map(preset => <option key={preset.name}>{preset.name}</option>)}
              </select>
            </label>
            <Button variant="tonal" icon="folder_open" disabled={!saved} onClick={load}>加载预设</Button>
            {saved && <Button variant="text" onClick={() => setDialog("delete")}>删除</Button>}
          </div>
          {custom && curve && <CurveEditor curve={curve} general={!!equalizer} busy={busy}
            rate={sampleRate && sampleRate >= 16000 ? sampleRate : 48000} change={next => {
            setMessage("");
            setDraft(next);
          }} />}
          {custom && !editable && <p className="edge2-error">
            {curve ? `请检查频率（20–20000 Hz 整数）、Q（${equalizer ? "0.1–10" : "大于 0 且小于 16"}）、增益（±12 dB）和前级（−24 至 +12 dB）。`
              : "耳机未返回可编辑的自定义曲线，请重新读取调音。"}
          </p>}
          <div className="app-row">
            <Button icon="check" disabled={cannotApply}
              onClick={() => {
                if (equalizer && curve) void run(1, curve.bands.length, curve);
                else if (custom && draft) void run(EDGE2.eqWrite, draft.bands.length, draft);
                else if (id != null) void run(EDGE2.eqSelect, id);
              }}>{applyLabel}</Button>
            <Button variant="outlined" icon="save" disabled={custom && !editable} onClick={() => {
              setName(savedName);
              setDialog("save");
            }}>保存预设</Button>
            {dirty && <Button variant="text" onClick={() => {
              setDraft(null);
              setSelected(null);
              setMessage("");
            }}>撤销编辑</Button>}
          </div>
        </fieldset>
      )}
      {message && <span role="status">{message}</span>}
      {error && <p className="edge2-error" role="alert">{error}</p>}
      {storageError && <p className="edge2-error" role="alert">{storageError}</p>}
      <Dialog open={!!dialog} title={dialog === "save" ? "保存本地预设" : "删除本地预设"}
        onClose={() => setDialog(null)} actions={<>
          <Button variant="text" onClick={() => setDialog(null)}>取消</Button>
          <Button disabled={busy || (dialog === "save" && !label)} onClick={persist}>
            {dialog === "delete" ? "确认删除" : presets.some(item => item.name === label) ? "覆盖保存" : "保存"}
          </Button>
        </>}>
        {dialog === "save" ? (
          <label className="md-field">预设名称
            <input autoFocus maxLength={48} value={name} onChange={event => setName(event.target.value)} />
            <span>保存在此浏览器，可在「本地预设」中加载。</span>
          </label>
        ) : `确定删除「${savedName}」？`}
      </Dialog>
    </section>
  );
}
