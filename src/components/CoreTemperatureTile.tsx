import { useState } from "react";
import {
  demoTemperatureCalibration,
  estimateCoreTemperature,
  loadTemperatureCalibration,
} from "../device/temperatureCalibration";

interface Props {
  mv: number | null;
  deviceId: string | null;
  demo: boolean;
}

export function CoreTemperatureTile({ mv, deviceId, demo }: Props) {
  const [calibration] = useState(() =>
    demo ? demoTemperatureCalibration : loadTemperatureCalibration(deviceId),
  );
  const reading = mv !== null && calibration ? estimateCoreTemperature(mv, calibration) : null;

  return (
    <div className="metric-tile">
      <span className="metric-tile__label">杰理核心温度</span>
      <span className="metric-tile__value md-mono">
        {reading ? `${reading.celsius.toFixed(1)} °C` : mv === null ? "暂无读数" : "待校准"}
      </span>
      {mv !== null && (
        <span className="metric-tile__sub">
          {reading && (
            demo ? "演示温度 · " : reading.extrapolated ? "超出校准范围，外推估算 · " : "校准估算 · "
          )}
          VTEMP {mv} mV
        </span>
      )}
    </div>
  );
}
