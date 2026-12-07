import { useState, type FormEvent } from "react";
import {
  isTemperatureCalibration,
  loadTemperatureCalibration,
  temperatureCalibrationStorageKey,
} from "../device/temperatureCalibration";
import { Button, Dialog } from "./M3Controls";

interface Props {
  mv: number | null;
  deviceId: string | null;
}

export function TemperatureCalibrationSettings({ mv, deviceId }: Props) {
  const [calibration, setCalibration] = useState(() => loadTemperatureCalibration(deviceId));
  const [open, setOpen] = useState(false);
  const [samples, setSamples] = useState<[number | null, number | null]>([null, null]);
  const [error, setError] = useState("");

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!deviceId) return;
    const fields = new FormData(event.currentTarget);
    const first = fields.get("temperature1");
    const second = fields.get("temperature2");
    const points = [
      { mv: samples[0], celsius: first ? Number(first) : NaN },
      { mv: samples[1], celsius: second ? Number(second) : NaN },
    ];
    if (!isTemperatureCalibration(points)) {
      setError("请采集两组不同的 VTEMP 读数，并分别填写不同的参考温度。");
      return;
    }
    try {
      localStorage.setItem(temperatureCalibrationStorageKey(deviceId), JSON.stringify(points));
    } catch {
      setError("浏览器无法保存校准数据。");
      return;
    }
    setCalibration(points);
    setOpen(false);
  }

  return (
    <section className="md-card md-card--outlined">
      <div className="md-card__header">
        <div>
          <h3 className="md-card__title">杰理核心温度</h3>
          <p className="md-card__subtitle">
            {!deviceId
              ? "设备未提供校准所需的标识"
              : mv === null
                ? "等待有效的 VTEMP 读数"
                : calibration
                  ? "校准已保存到当前浏览器"
                  : "采集两个参考温度，使概览页显示摄氏度。"}
          </p>
        </div>
        {deviceId && (
          <Button
            variant="tonal"
            disabled={mv === null}
            onClick={() => {
              setSamples([calibration?.[0].mv ?? null, calibration?.[1].mv ?? null]);
              setError("");
              setOpen(true);
            }}
          >
            校准温度
          </Button>
        )}
      </div>
      <Dialog
        open={open}
        title="两点温度校准"
        onClose={() => setOpen(false)}
        actions={
          <>
            <Button variant="text" onClick={() => setOpen(false)}>取消</Button>
            <Button type="submit" form="temperature-calibration">保存校准</Button>
          </>
        }
      >
        <form id="temperature-calibration" className="temperature-calibration" onSubmit={save}>
          <p>让芯片在两个不同的已知温度下分别达到热平衡，填写参考温度，并采集各自的 VTEMP。请避免用室温代替仍在发热的芯片温度。</p>
          <p>当前 VTEMP {mv === null ? "暂无读数" : `${mv} mV`}</p>
          {([0, 1] as const).map((index) => (
            <div className="temperature-calibration__point" key={index}>
              <label>
                参考温度 {index + 1}（°C）
                <input
                  name={`temperature${index + 1}`}
                  type="number"
                  step="any"
                  required
                  defaultValue={calibration?.[index].celsius}
                />
              </label>
              <Button
                variant="outlined"
                compact
                disabled={mv === null}
                onClick={() => {
                  setError("");
                  setSamples(([first, second]) => index === 0 ? [mv, second] : [first, mv]);
                }}
              >
                采集点 {index + 1}{samples[index] !== null ? ` · ${samples[index]} mV` : ""}
              </Button>
            </div>
          ))}
          {error && <div role="alert">{error}</div>}
        </form>
      </Dialog>
    </section>
  );
}
