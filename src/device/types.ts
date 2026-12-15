import type {
  DetailReport,
  Edge2Report,
  Edge2Tuning,
  EqualizerReport,
  ScanEntry,
  SlotEntry,
  StatusReport,
} from "../../protocol.mjs";

export type TransportKind = "hid" | "usb" | "demo";

export interface FirmwareVersion {
  firmware: string;
  protocol: number;
  temperatureDeviceId: string | null;
}

export interface DeviceSnapshot {
  version: FirmwareVersion;
  status: StatusReport;
  detail: DetailReport;
  slots: SlotEntry[];
  scan: ScanEntry[];
  edge2?: Edge2Report;
  tuning?: Edge2Tuning;
  equalizer?: EqualizerReport;
}

export interface Notice {
  id: number;
  text: string;
  severity: "info" | "error";
}

export interface DeviceState {
  connected: boolean;
  attaching: boolean;
  busy: boolean;
  transportKind: TransportKind | null;
  snapshot: DeviceSnapshot | null;
  statusText: string;
  notice: Notice | null;
  hasHid: boolean;
  hasUsb: boolean;
  isFileProtocol: boolean;
}

export const OP = {
  CONNECT: 1,
  DISCONNECT: 2,
  CONNECT_SLOT: 3,
  UPGRADE: 7,
  MEDIA_KEY: 9,
  AUTO_PAIR: 10,
  SELECT_SLOT: 12,
  SWAP_SLOTS: 13,
  CLEAR_SLOT: 14,
  PAIR_SCAN_RESULT: 15,
  SCAN: 16,
  BOOT_CONNECT: 24,
  CONN_MODE: 25,
  USB_VOLUME: 26,
  BUTTON_MODE: 37,
  CODEC_PREF: 49,
  SAVE: 50,
  LHDC_RATE: 51,
  LDAC_MODE: 52,
  LDAC_QUALITY: 53,
  LHDC_MODE: 54,
  LONG_BUTTON_MODE: 55,
  EDGE2: 56,
  EQUALIZER: 57,
  TX_POWER: 58,
  RF_SWITCH: 59,
} as const;

export const EDGE2 = {
  refresh: 0, mode: 1, prompts: 2, volume: 3,
  wear: 4, dual: 5, ldac: 6, lhdc: 7,
  eqRead: 8, eqSelect: 9, eqWrite: 10,
} as const;

export const MEDIA_KEY = {
  PLAY_PAUSE: 1,
  NEXT: 2,
  PREV: 3,
} as const;

export function describeConnectionState(
  s: StatusReport,
  x: DetailReport,
): {
  label: string;
  tone: "connected" | "busy" | "warning" | "idle";
  icon: string;
} {
  if (!(x.flags & 64)) {
    return { label: "蓝牙未就绪", tone: "warning", icon: "bluetooth_disabled" };
  }
  if (s.connected) {
    return {
      label: s.streaming ? "耳机已连接 · 播放中" : "耳机已连接",
      tone: "connected",
      icon: s.streaming ? "headphones" : "bluetooth_connected",
    };
  }
  if (x.timeout) {
    return { label: "A2DP 协商超时", tone: "warning", icon: "sync_problem" };
  }
  if (s.connecting) {
    return { label: "正在连接耳机", tone: "busy", icon: "bluetooth_searching" };
  }
  if (s.scanning) {
    return { label: "正在扫描附近耳机", tone: "busy", icon: "radar" };
  }
  if (x.flags & 1) {
    return { label: "等待 A2DP 协商", tone: "busy", icon: "sync" };
  }
  return { label: "耳机未连接", tone: "idle", icon: "bluetooth" };
}
