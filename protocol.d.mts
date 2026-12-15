export const VID: number;
export const PID: number;
export const codecNames: readonly string[];
export const LHDC_RATE_OP: number;
export const LDAC_MODE_OP: number;
export const LDAC_QUALITY_OP: number;
export const LHDC_MODE_OP: number;
export const TX_POWER_AUTO: number;
export const TX_POWER_MAX: number;
export const ldacQualities: readonly string[];
export const ldacRateProfiles: readonly {
  quality: number; name: string; rate44: number; rate48: number;
}[];
export function ldacBitrateKbps(quality: number, rate: number): number;
export const lhdcRates: Readonly<Record<number, number>>;
export const results: readonly string[];
export const reports: Readonly<Record<number, number>>;
export const reasons: readonly string[];

export interface StatusReport {
  connected: boolean;
  streaming: boolean;
  connecting: boolean;
  scanning: boolean;
  slot: number;
  codec: number;
  batteryPercent: number | null;
  boot: boolean;
  uac: 1 | 2;
  usbRate: number;
  usbBits: number;
  coreTemperatureSensorMv: number | null;
  mode: number;
  volume: number;
  txPower: number | null;
  rfSwitch: number | null;
  button: number;
  longButton: number;
  ldacMode: number;
  ldacQuality: number;
  ldacBackendMask: number;
  ldacActiveMode: number;
  lhdcMode: number;
  lhdcBackendMask: number;
  lhdcActiveMode: number;
  disabled: number;
  peer: string;
  edge2State: number;
  edge2Eq: boolean;
  hasEqualizer: boolean;
}

export const EQ_USER: 63;
export interface EqBand {
  frequency: number;
  q: number;
  type: number;
  gain: number;
}
export interface EqCurve {
  preamp: number;
  bands: EqBand[];
}
export interface Edge2Tuning {
  presets: number[];
  active: number;
  curve: EqCurve | null;
}
export function validCurve(curve: unknown): curve is EqCurve;
export function validEqualizer(curve: unknown): curve is EqCurve;
export interface EqualizerReport {
  enabled: boolean;
  error: boolean;
  curve: EqCurve;
}
export function equalizer(data: ArrayBufferView): EqualizerReport;
export function encodeCurve(curve: EqCurve): Uint8Array;
export function eqChunks(request: Uint8Array, curve: EqCurve): Uint8Array[];
export function edge2Eq(data: ArrayBufferView): {
  result: number;
  token: number;
  peer: string;
  action: number;
  tuning?: Edge2Tuning;
};

export interface Edge2Report {
  result: number;
  token: number;
  peer: string;
  battery: number | null;
  mode: number | null;
  prompts: number | null;
  volume: number | null;
  wear: number | null;
  dual: number | null;
  ldac: number | null;
  lhdc: number | null;
  firmware: string;
  action: number;
}
export function edge2(data: ArrayBufferView): Edge2Report;

export function temperatureDeviceId(data: DataView | Uint8Array): string | null;

export interface DetailReport {
  result: number;
  op: number;
  preference: number;
  supported: number;
  disabled: number;
  actual: number;
  flags: number;
  rate: number;
  bits: number;
  bitrate: number;
  generation: number;
  packets: number;
  busy: number;
  overflow: number;
  revision: number;
  saved: number;
  token: number;
  queued: number;
  fallback: boolean;
  nativeResult: number;
  channels: number;
  mode: number;
  bitpool: number;
  nchannels: number;
  blocks: number;
  subbands: number;
  allocation: number;
  frameSamples: number;
  negotiationPreference: number;
  timeout: boolean;
  attempts: number;
  encrypted: boolean;
  lhdcRate: number;
  lhdcMaxRate: number;
}

export interface SlotEntry {
  slot: number;
  valid: boolean;
  address: string;
  name: string;
}

export interface ScanEntry {
  index: number;
  address: string;
  rssi: number;
  name: string;
}

export interface DeviceTransport {
  raw: HIDDevice | USBDevice;
  open(): Promise<void>;
  get(id: number): Promise<DataView>;
  set(data: Uint8Array, id?: number): Promise<void>;
  close(): Promise<void>;
}

export function command(
  op: number,
  value?: number,
  extra?: number,
  token?: number,
  sessionTag?: number,
): Uint8Array;

export function hidPayload(id: number, data: ArrayBufferView): DataView;
export function text(d: DataView, offset: number, size: number): string;
export function address(d: DataView, offset: number): string;
export function status(data: ArrayBufferView): StatusReport;
export function detail(data: ArrayBufferView): DetailReport;
export function codecParameters(detail: DetailReport): string;
export function slots(data: ArrayBufferView): SlotEntry[];
export function scan(data: ArrayBufferView): ScanEntry[];
export function hidTransport(device: HIDDevice): DeviceTransport;
export function usbTransport(device: USBDevice): DeviceTransport;
