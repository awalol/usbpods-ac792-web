import {
  encodeCurve,
  EQ_USER,
  LHDC_RATE_OP,
  TX_POWER_AUTO,
  TX_POWER_MAX,
  lhdcRates,
  type DeviceTransport,
} from "../../protocol.mjs";
import { EDGE2, OP } from "./types";

interface DemoSlot {
  valid: boolean;
  addr: [number, number, number, number, number, number];
  name: string;
}

function writeString(buf: Uint8Array, offset: number, maxLen: number, str: string): void {
  const encoded = new TextEncoder().encode(str);
  const len = Math.min(encoded.length, maxLen - 1);
  buf.set(encoded.subarray(0, len), offset);
}

/**
 * Binary-accurate AC7925BE mock transport for offline UI preview and tests.
 * Speaks the exact same HID/WebUSB report wire format parsed by protocol.mjs.
 */
export function createDemoTransport(): DeviceTransport {
  let opened = false;
  let connected = true;
  let streaming = true;
  let scanning = false;
  let slot = 1;
  let boot = true;
  let connMode = 1;
  let volume = 72;
  let txPower = TX_POWER_AUTO;
  let rfSwitch = 0;
  let buttonMode = 3;
  let longButtonMode = 1;
  let preference = 5;
  let negotiationPreference = 5;
  let actual = 5;
  let lhdcRate = 2; // 400 kbps
  let ldacMode = 1;
  let ldacQuality = 0;
  let lhdcMode = 1;
  let revision = 3;
  let saved = 3;
  let lastOp = 0;
  let lastToken = 0;
  let lastResult = 0;
  let packets = 14820;

  const slotData: [DemoSlot, DemoSlot] = [
    { valid: true, addr: [0x24, 0x71, 0x52, 0xaa, 0x18, 0x09], name: "MOONDROP EDGE 2" },
    { valid: true, addr: [0x8c, 0xde, 0x52, 0x3b, 0x77, 0x10], name: "Nothing Ear (2024)" },
  ];

  let scanResults: Array<{
    addr: [number, number, number, number, number, number];
    rssi: number;
    name: string;
  }> = [
    { addr: [0x24, 0x71, 0x52, 0xaa, 0x18, 0x09], rssi: -34, name: "MOONDROP EDGE 2" },
    { addr: [0x94, 0xdb, 0x56, 0x22, 0xc0, 0x4f], rssi: -58, name: "Sony WH-1000XM5" },
    { addr: [0xe0, 0x9d, 0xfa, 0x11, 0x45, 0x82], rssi: -69, name: "Edifier NeoBuds Pro 2" },
  ];

  const activeSlot = () => slotData[slot - 1];
  const hasEdge2 = () => connected && activeSlot().name === "MOONDROP EDGE 2";
  const headset = new Uint8Array([80, 4, 1, 65, 1, 0, 0, 1, 1]);
  let edgeAction = 0;
  const presets = [0, 1, 2, 3, 4, EQ_USER];
  let activePreset: number = EQ_USER;
  const curve = encodeCurve({
    preamp: -2,
    bands: [60, 250, 1000, 4000, 10000].map((frequency, i) => ({
      frequency, q: 1, type: 0, gain: [2, -1, 0, 1.5, 0][i],
    })),
  });
  let upload: Uint8Array | undefined;
  let generalUpload: Uint8Array | undefined;
  const general = new Uint8Array(76);
  general.set([1, 0, 10, 0]);
  general.set(encodeCurve({
    preamp: 0,
    bands: [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000].map(frequency =>
      ({ frequency, q: 1, type: 0, gain: 0 })),
  }), 4);

  const buildReport = (id: number): DataView => {
    if (id === 12) {
      const buf = new Uint8Array(16);
      buf[0] = 1;
      buf[1] = 3;
      buf[2] = 3;
      buf[4] = 0x20;
      buf[5] = 0xc0;
      buf[6] = 0x01;
      return new DataView(buf.buffer);
    }

    if (id === 4) {
      const buf = new Uint8Array(16);
      const view = new DataView(buf.buffer);
      view.setUint16(0, 3, true);
      writeString(buf, 2, 14, "AC7925BE-8");
      return view;
    }

    if (id === 3) {
      const buf = new Uint8Array(40);
      const view = new DataView(buf.buffer);
      buf[0] = 1;
      buf[1] =
        (connected ? 1 : 0) |
        (connected && streaming ? 2 : 0) |
        (scanning ? 32 : 0);
      buf[2] = 127;
      buf[3] = slot;
      buf[4] = rfSwitch + 1;
      buf[7] = connected ? actual : 0;
      buf[8] = connected ? 80 : 0xff;
      buf[9] = (boot ? 1 : 0) | 16 | 4 | 64; // UAC1
      buf[10] = connMode;
      buf[11] = volume;
      // 96 kHz, 24-bit USB PCM format
      view.setUint32(12, 96000 | (24 << 20), true);
      buf[16] = txPower === TX_POWER_AUTO ? txPower : txPower + 1;
      buf[17] = longButtonMode;
      buf[18] = buttonMode;
      buf[19] = ldacMode;
      buf[20] = ldacQuality;
      buf[21] = 3;
      buf[22] = actual === 3 && connected ? ldacMode + 1 : 0;
      buf[23] = actual === 5 && connected ? lhdcMode + 1 : 0;
      buf[26] = lhdcMode;
      buf[27] = 3;
      buf[31] = hasEdge2() ? 2 : 1;
      buf[38] = 1;
      buf[39] = 1;
      view.setUint16(24, 628, true);
      const kbps = actual === 5 ? lhdcRates[lhdcRate] : actual === 3 ? [990, 660, 330][ldacQuality] : 357;
      view.setUint16(28, connected ? kbps : 0, true);
      if (connected && activeSlot().valid) {
        buf.set(activeSlot().addr, 32);
      }
      return view;
    }

    if (id === 13) {
      if (connected && streaming) {
        packets += 120;
      }
      const buf = new Uint8Array(64);
      const view = new DataView(buf.buffer);
      buf[0] = 1;
      buf[1] = lastResult;
      buf[2] = lastOp;
      buf[3] = preference;
      buf[4] = (1 << 1) | (1 << 3) | (1 << 5);
      buf[5] = 0;
      buf[6] = connected ? actual : 0;
      buf[7] =
        (connected ? 1 : 0) |
        (connected && streaming ? 2 : 0) |
        (scanning ? 8 : 0) |
        (connected ? 32 : 0) |
        64 | // BT ready
        (connected && actual === 5 ? 128 : 0); // 24-bit on LHDC V5
      view.setUint32(8, connected ? (actual === 5 ? 96000 : 48000) : 0, true);
      const bitrate = actual === 5 ? lhdcRates[lhdcRate] * 1000 :
        actual === 3 ? [990000, 660000, 330000][ldacQuality] : 357000;
      view.setUint32(12, connected ? bitrate : 0, true);
      view.setUint32(16, 4, true);
      view.setUint32(20, packets, true);
      view.setUint32(24, 0, true);
      view.setUint32(28, 0, true);
      view.setUint32(32, revision, true);
      view.setUint32(36, saved, true);
      view.setUint16(40, lastToken, true);
      buf[42] = 0;
      buf[43] =
        negotiationPreference !== 0 && negotiationPreference !== actual ? 1 : 0;
      view.setInt32(44, 0, true);
      view.setUint16(48, connected ? 0x05 : 0x00, true);
      buf[50] = 3; // Joint Stereo
      buf[51] = 53;
      buf[52] = 2;
      buf[53] = 16;
      buf[54] = 8;
      buf[55] = 0;
      view.setUint16(56, actual === 5 ? 480 : 128, true);
      buf[58] = negotiationPreference;
      buf[59] = 0;
      buf[60] = 1;
      buf[61] = connected ? 1 : 0;
      buf[62] = lhdcRate;
      buf[63] = 5;
      return view;
    }

    if (id === 17) return new DataView(general.slice().buffer);

    if (id === 15) {
      const buf = new Uint8Array(147);
      buf[0] = 1;
      buf[1] = hasEdge2() ? lastResult : 6;
      const view = new DataView(buf.buffer);
      view.setUint16(2, lastToken, true);
      buf.set(activeSlot().addr, 4);
      buf[10] = edgeAction;
      buf[11] = presets.length;
      buf.set(presets, 12);
      buf[45] = activePreset;
      buf[46] = (curve.length - 2) / 7;
      buf.set(curve, 47);
      return view;
    }

    if (id === 14) {
      const buf = new Uint8Array(36);
      buf[0] = 1;
      buf[1] = hasEdge2() ? lastResult : 6;
      const view = new DataView(buf.buffer);
      view.setUint16(2, lastToken, true);
      buf.set(activeSlot().addr, 4);
      buf.set(headset, 10);
      writeString(buf, 19, 16, "1.2.5");
      buf[35] = edgeAction;
      return view;
    }

    if (id === 5) {
      const buf = new Uint8Array(80);
      buf[0] = slot;
      slotData.forEach((entry, i) => {
        const o = 1 + i * 39;
        buf[o] = entry.valid ? 1 : 0;
        if (entry.valid) {
          buf.set(entry.addr, o + 1);
          writeString(buf, o + 7, 32, entry.name);
        }
      });
      return new DataView(buf.buffer);
    }

    if (id === 6) {
      const buf = new Uint8Array(126);
      buf[0] = scanResults.length;
      scanResults.forEach((entry, i) => {
        const o = 1 + i * 31;
        buf.set(entry.addr, o);
        buf[o + 6] = entry.rssi & 0xff;
        writeString(buf, o + 7, 24, entry.name);
      });
      return new DataView(buf.buffer);
    }

    throw new Error(`Unsupported report ID ${id}`);
  };

  return {
    raw: { productName: "USBPods AC7925BE (Demo)" } as unknown as HIDDevice,
    async open() {
      opened = true;
    },
    async get(id: number) {
      if (!opened) throw new Error("Demo device is closed");
      return buildReport(id);
    },
    async set(data: Uint8Array, id = 2) {
      if (!opened) throw new Error("Demo device is closed");
      if (id === 16) {
        if (data[0] === OP.EQUALIZER && data[3] === 7) {
          if (!upload || !upload.subarray(0, 10).every((b, i) => i === 3 || b === data[i])) {
            throw new Error("通用调音分包不匹配");
          }
          generalUpload = new Uint8Array(72);
          generalUpload.set(upload.subarray(8, 59));
          generalUpload.set(data.subarray(10, 31), 51);
          return;
        }
        generalUpload = undefined;
        upload = data.slice();
        return;
      }
      const op = data[0];
      const value = data[1];
      const extra = data[2];
      lastOp = op;
      lastToken = data[6] | (data[7] << 8);
      lastResult = 0;

      switch (op) {
        case OP.EQUALIZER:
          if (value > 1 || extra !== 10 || !generalUpload || !data.every((b, i) => b === upload?.[i])) {
            lastResult = 2;
          } else {
            general[1] = value;
            general.set(generalUpload, 4);
            generalUpload = undefined;
            upload = undefined;
            saved = ++revision;
          }
          break;
        case OP.EDGE2:
          edgeAction = value;
          if (!hasEdge2()) lastResult = 6;
          else if (value === EDGE2.eqRead) break;
          else if (value === EDGE2.eqSelect && presets.includes(extra)) activePreset = extra;
          else if (value === EDGE2.eqWrite && upload && curve.length === 2 + 7 * extra &&
                   data.every((byte, i) => byte === upload?.[i])) {
            curve.set(upload.subarray(8, 8 + curve.length));
            upload = undefined;
            activePreset = EQ_USER;
          }
          else if (value > EDGE2.lhdc || extra > [0, 4, 1, 100, 1, 1, 1, 1][value]) lastResult = 2;
          else if (value !== EDGE2.refresh) headset[value] = extra;
          break;
        case OP.CONNECT:
          connected = activeSlot().valid;
          scanning = false;
          negotiationPreference = preference;
          actual = preference === 1 ? 1 : preference === 3 ? 3 : 5;
          break;
        case OP.DISCONNECT:
          connected = false;
          streaming = false;
          break;
        case OP.CONNECT_SLOT:
          if (value === 1 || value === 2) {
            slot = value;
            connected = activeSlot().valid;
            scanning = false;
            negotiationPreference = preference;
            actual = preference === 1 ? 1 : preference === 3 ? 3 : 5;
          }
          break;
        case OP.MEDIA_KEY:
          if (value === 1 && connected) {
            streaming = !streaming;
          }
          break;
        case OP.SELECT_SLOT:
          if (value === 1 || value === 2) {
            slot = value;
            revision++;
          }
          break;
        case OP.SWAP_SLOTS: {
          const tmp = slotData[0];
          slotData[0] = slotData[1];
          slotData[1] = tmp;
          revision++;
          break;
        }
        case OP.CLEAR_SLOT:
          if (value === 1 || value === 2) {
            slotData[value - 1] = { valid: false, addr: [0, 0, 0, 0, 0, 0], name: "" };
            if (slot === value) {
              connected = false;
              streaming = false;
            }
            revision++;
          }
          break;
        case OP.SCAN:
          scanning = true;
          connected = false;
          streaming = false;
          setTimeout(() => {
            scanning = false;
          }, 1500);
          break;
        case OP.PAIR_SCAN_RESULT:
          if (scanResults[value]) {
            const pick = scanResults[value];
            slotData[slot - 1] = { valid: true, addr: [...pick.addr], name: pick.name };
            connected = true;
            streaming = true;
            scanning = false;
            revision++;
          }
          break;
        case OP.AUTO_PAIR:
          if (scanResults[0]) {
            slotData[slot - 1] = {
              valid: true,
              addr: [...scanResults[0].addr],
              name: scanResults[0].name,
            };
            connected = true;
            streaming = true;
            scanning = false;
            revision++;
          }
          break;
        case OP.BOOT_CONNECT:
          boot = extra === 1;
          revision++;
          break;
        case OP.CONN_MODE:
          connMode = value;
          revision++;
          break;
        case OP.TX_POWER:
          if (value > TX_POWER_MAX && value !== TX_POWER_AUTO) {
            lastResult = 2;
          } else if (txPower !== value) {
            txPower = value;
            revision++;
            saved = revision;
          }
          break;
        case OP.RF_SWITCH:
          if (value > 1) {
            lastResult = 2;
          } else if (rfSwitch !== value) {
            rfSwitch = value;
            revision++;
            saved = revision;
          }
          break;
        case OP.USB_VOLUME:
          volume = Math.max(0, Math.min(100, value));
          revision++;
          break;
        case OP.BUTTON_MODE:
          if (![1, 3, 4, 5].includes(value)) lastResult = 3;
          else if (buttonMode !== value) { buttonMode = value; revision++; }
          break;
        case OP.LONG_BUTTON_MODE:
          if (value < 1 || value > 4) lastResult = 3;
          else if (longButtonMode !== value) { longButtonMode = value; revision++; }
          break;
        case OP.CODEC_PREF:
          preference = value;
          revision++;
          break;
        case OP.LDAC_MODE:
        case OP.LDAC_QUALITY:
          if (value > (op === OP.LDAC_MODE ? 1 : 2)) {
            lastResult = 2;
          } else {
            if (op === OP.LDAC_MODE) ldacMode = value;
            else ldacQuality = value;
            revision++;
            saved = revision;
          }
          break;
        case OP.LHDC_MODE:
          if (value > 1) lastResult = 2;
          else { lhdcMode = value; revision++; saved = revision; }
          break;
        case LHDC_RATE_OP:
          if (lhdcRates[value]) {
            lhdcRate = value;
            revision++;
            saved = revision;
          }
          break;
        case OP.SAVE:
          saved = revision;
          break;
        case OP.UPGRADE:
          break;
        default:
          lastResult = 3;
      }
    },
    async close() {
      opened = false;
    },
  };
}
