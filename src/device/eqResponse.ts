import type { EqBand, EqCurve } from "../../protocol.mjs";

export function frequencyAtPosition(position: number) {
  return 20 * 1000 ** Math.max(0, Math.min(1, position));
}

export function positionAtFrequency(frequency: number) {
  return Math.log10(Math.max(20, Math.min(20000, frequency)) / 20) / 3;
}

const db = (ratio: number) => 10 * Math.log10(Math.max(ratio, 1e-12));

// Evaluate the squared magnitude in the bilinear transform's frequency domain.
// Precompute the band constants once per curve, then sample the whole cascade.
function bandResponse(band: EqBand, general: boolean, rate: number) {
  const type = general ? [13, 10, 11][band.type] : band.type;
  const center = Math.tan(Math.PI * band.frequency / rate);
  const amplitude = 10 ** (band.gain / 40);
  const power = amplitude ** 2;
  return (warped: number) => {
    const x = (warped / center) ** 2;
    const damping = x / (band.q ** 2);
    const square = (1 - x) ** 2;
    switch (type) {
      case 1: return -db(1 + x);
      case 2: return db(x / (1 + x));
      case 3:
      case 9: return 0;
      case 4: return db(power * (power + x) / (1 + power * x));
      case 5: return db(power * (1 + power * x) / (power + x));
      case 6: return db((1 + power * x) / (power + x));
      case 7: return -db(square + damping);
      case 8: return db(x * x / (square + damping));
      case 10:
      case 11:
      case 12: {
        const low = db(power * ((amplitude - x) ** 2 + amplitude * damping)
          / ((1 - amplitude * x) ** 2 + amplitude * damping));
        if (type === 10) return low;
        return (type === 11 ? band.gain : band.gain / 2) - low;
      }
      default:
        // Preview EDGE 2's default type 0 as a peak, like explicit PEQ type 13.
        return db((square + damping * power) / (square + damping / power));
    }
  };
}

export function responseFor(curve: EqCurve, general: boolean, rate: number) {
  const filters = curve.bands
    .filter(band => band.frequency < rate / 2)
    .map(band => bandResponse(band, general, rate));
  return (frequency: number) => {
    const warped = Math.tan(Math.PI * frequency / rate);
    return filters.reduce((sum, filter) => sum + filter(warped), curve.preamp);
  };
}
