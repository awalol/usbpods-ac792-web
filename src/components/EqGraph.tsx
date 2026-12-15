import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { validCurve, validEqualizer, type EqBand, type EqCurve } from "../../protocol.mjs";
import { frequencyAtPosition, positionAtFrequency, responseFor } from "../device/eqResponse";

interface Props {
  curve: EqCurve;
  general: boolean;
  rate: number;
  selected: number;
  disabled: boolean;
  select: (index: number) => void;
  patch: (index: number, changes: Partial<EqBand>) => void;
}

const ticks = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000];
const clampGain = (value: number) => Math.max(-12, Math.min(12, Math.round(value * 10) / 10));
const signed = (value: number) => value > 0 ? `+${value}` : String(value);
const frequencyX = (frequency: number) => positionAtFrequency(frequency) * 100;

export function EqGraph({ curve, general, rate, selected, disabled, select, patch }: Props) {
  const fillId = useId().replaceAll(":", "");
  const plot = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    id: number; x: number; y: number; band: EqBand; width: number; height: number;
  } | null>(null);
  const [lockedScale, lockScale] = useState<number | null>(null);
  const valid = general ? validEqualizer(curve) : validCurve(curve);
  const endFrequency = Math.min(20000, rate / 2 - 1);
  const end = frequencyX(endFrequency) / 100;
  const response = responseFor(curve, general, rate);
  const positions = Array.from({ length: 481 }, (_, index) => end * index / 480);
  // Include exact centers so narrow peaks aren't missed between samples.
  for (const band of curve.bands) {
    if (band.frequency <= endFrequency) positions.push(positionAtFrequency(band.frequency));
  }
  const samples = valid ? positions.sort((a, b) => a - b).map(position => ({
    position, gain: response(frequencyAtPosition(position)),
  })) : [];
  const peak = Math.max(12, ...samples.map(point => Math.abs(point.gain)));
  const scale = lockedScale ?? Math.min(48, 12 * Math.ceil((peak - 0.001) / 12));
  const top = (gain: number) => (1 - gain / scale) * 50;
  const path = samples.map(({ position, gain }, index) =>
    `${index ? "L" : "M"}${(1000 * position).toFixed(2)} ${top(gain).toFixed(3)}`).join(" ");

  function start(event: PointerEvent<HTMLButtonElement>, index: number) {
    if (disabled || event.button !== 0 || !event.isPrimary || !plot.current) return;
    const { width, height } = plot.current.getBoundingClientRect();
    drag.current = {
      id: event.pointerId, x: event.clientX, y: event.clientY,
      band: curve.bands[index], width, height,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    select(index);
    lockScale(scale);
  }

  function move(event: PointerEvent<HTMLButtonElement>, index: number) {
    const origin = drag.current;
    if (!origin || event.pointerId !== origin.id || disabled) return;
    const dx = event.clientX - origin.x;
    const dy = event.clientY - origin.y;
    const position = positionAtFrequency(origin.band.frequency) + dx / origin.width;
    const frequency = Math.round(frequencyAtPosition(position));
    const gain = dy ? clampGain(origin.band.gain - dy * 2 * scale / origin.height) : origin.band.gain;
    if (frequency !== curve.bands[index].frequency || gain !== curve.bands[index].gain) {
      patch(index, { frequency, gain });
    }
  }

  function stop() {
    drag.current = null;
    lockScale(null);
  }

  function adjust(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const band = curve.bands[index];
    const step = event.shiftKey ? 10 : 1;
    switch (event.key) {
      case "ArrowLeft":
      case "ArrowRight":
        patch(index, { frequency: Math.max(20, Math.min(20000,
          band.frequency + (event.key === "ArrowLeft" ? -step : step))) });
        break;
      case "ArrowUp":
      case "ArrowDown":
        patch(index, { gain: clampGain(band.gain + (event.key === "ArrowUp" ? step : -step) / 10) });
        break;
      default: return;
    }
    event.preventDefault();
  }

  return (
    <div className="eq-graph">
      <div className="eq-legend">
        <strong>频响预览</strong>
        <span className="eq-line-key">总增益</span>
        <span className="eq-dot-key">单段增益</span>
        <span>{general ? "" : "估算 · "}{rate / 1000} kHz</span>
      </div>
      <div className="eq-plot" ref={plot}>
        {[scale, scale / 2, 0, -scale / 2, -scale].map(value => (
          <div key={value} className={`eq-horizontal ${value === 0 ? "eq-zero" : ""}`}
            style={{ top: `${top(value)}%` }}><span>{signed(value)}</span></div>
        ))}
        {ticks.map(hz => (
          <div className="eq-vertical" key={hz} data-hz={hz} style={{ left: `${frequencyX(hz)}%` }}>
            <span>{hz >= 1000 ? `${hz / 1000}k` : hz}</span>
          </div>
        ))}
        <span className="eq-axis-db">dB</span>
        <span className="eq-axis-hz">Hz</span>
        {valid && (
          <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
                <stop stopColor="currentColor" stopOpacity=".24" />
                <stop offset="1" stopColor="currentColor" stopOpacity=".02" />
              </linearGradient>
            </defs>
            <path d={`${path} L${end * 1000} 100 H0 Z`} fill={`url(#${fillId})`} />
            <path d={path} stroke="currentColor" strokeWidth="2.5" vectorEffect="non-scaling-stroke" fill="none" />
          </svg>
        )}
        {end < 1 && <div className="eq-outside" style={{ left: `${end * 100}%` }} />}
        {curve.bands.map((band, index) => {
          if (!(band.frequency >= 20 && band.frequency <= 20000 && Math.abs(band.gain) <= 12)) return null;
          const label = `第 ${index + 1} 段，${band.frequency} Hz，${signed(Number(band.gain.toFixed(2)))} dB`;
          return (
            <button key={index} type="button" className="eq-point" aria-label={label}
              aria-pressed={selected === index} title={label}
              aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"
              disabled={disabled}
              style={{ left: `${frequencyX(band.frequency)}%`, top: `${top(band.gain)}%` }}
              onFocus={() => select(index)} onClick={() => select(index)}
              onPointerDown={event => start(event, index)} onPointerMove={event => move(event, index)}
              onPointerUp={stop} onPointerCancel={stop}
              onLostPointerCapture={stop} onKeyDown={event => adjust(event, index)}>
              <span>{index + 1}</span>
            </button>
          );
        })}
      </div>
      {peak > scale + 0.001 && <span>总增益超出当前 ±{scale} dB 显示范围</span>}
      {end < 1 && <span>有效频率低于 {rate / 2000} kHz</span>}
      {!valid && <span className="edge2-error">参数超出范围，频响预览暂停</span>}
    </div>
  );
}
