import { describe, expect, it } from "vitest";
import {
  codecParameters,
  command,
  detail,
  hidPayload,
  LHDC_RATE_OP,
  lhdcRates,
  ldacBitrateKbps,
  LHDC_MODE_OP,
  scan,
  slots,
  status,
  temperatureDeviceId,
} from "../protocol.mjs";

describe("AC7925BE wire protocol", () => {
  it("only shows valid battery percentages from the connected headset", () => {
    const report = new Uint8Array(40);
    report[1] = 1;
    for (const percent of [0, 10, 70, 100, 101, 255]) {
      report[8] = percent;
      expect(status(report).batteryPercent).toBe(percent <= 100 ? percent : null);
    }
    report[1] = 0;
    report[8] = 80;
    expect(status(report).batteryPercent).toBeNull();
  });
  it("labels LDAC quality rates for each supported sampling rate", () => {
    expect([0,1,2].map(q=>ldacBitrateKbps(q,44100))).toEqual([909,606,303]);
    expect([0,1,2].map(q=>ldacBitrateKbps(q,48000))).toEqual([990,660,330]);
    expect([0,1,2].map(q=>ldacBitrateKbps(q,96000))).toEqual([990,660,330]);
  });
  it("decodes independent LHDC mode fields without changing LDAC or VTEMP", () => {
    const report=new Uint8Array(40);
    report[19]=1;report[23]=2;report[26]=1;report[27]=3;
    new DataView(report.buffer).setUint16(24,1341,true);
    const s=status(report);
    expect(s.ldacMode).toBe(1);
    expect(s.lhdcMode).toBe(1);
    expect(s.lhdcActiveMode).toBe(2);
    expect(s.lhdcBackendMask).toBe(3);
    expect(s.coreTemperatureSensorMv).toBe(1341);
    expect(status(new Uint8Array(40)).lhdcBackendMask).toBe(0);
    expect(Array.from(command(LHDC_MODE_OP,0))).toEqual([54,0,0,0,0,0,0,0]);
  });
  it("encodes 8-byte commands with token and sessionTag", () => {
    expect(Array.from(command(LHDC_RATE_OP, 4, 0, 0x1234, 0xabcd))).toEqual([
      51, 4, 0, 0, 0xcd, 0xab, 0x34, 0x12,
    ]);
    expect(() => command(26, 256)).toThrow(/范围/);
  });

  it("decodes USB PCM format (rate & bits) and 24-bit BT flag", () => {
    const r3 = new Uint8Array(40);
    const v3 = new DataView(r3.buffer);
    r3[1] = 3; // connected + streaming
    r3[3] = 2; // slot 2
    r3[9] = 1 | 4; // boot + UAC1
    r3[11] = 80;
    v3.setUint32(12, 96000 | (24 << 20), true);
    const s = status(r3);
    expect(s.connected).toBe(true);
    expect(s.streaming).toBe(true);
    expect(s.uac).toBe(1);
    expect(s.usbRate).toBe(96000);
    expect(s.usbBits).toBe(24);
    expect(s.volume).toBe(80);

    const r13 = new Uint8Array(64);
    const v13 = new DataView(r13.buffer);
    r13[0] = 1;
    r13[6] = 5; // LHDC V5
    r13[7] = 64 | 128; // ready + 24-bit
    v13.setUint32(8, 96000, true);
    v13.setUint32(12, 1000000, true);
    v13.setUint16(56, 480, true);
    r13[62] = 5;
    r13[63] = 5;
    const d = detail(r13);
    expect(d.bits).toBe(24);
    expect(lhdcRates[d.lhdcRate]).toBe(1000);
    expect(codecParameters(d)).toBe("samples/frame=480");
  });

  it("validates HID report framing with nonzero DataView byteOffset and Windows padding", () => {
    const wrapped = new Uint8Array(250);
    wrapped[5] = 3; // report ID 3
    wrapped[5 + 1 + 3] = 1; // slot 1
    const payload = hidPayload(3, new DataView(wrapped.buffer, 5, 242));
    expect(status(payload).slot).toBe(1);
  });

  it("decodes the VTEMP voltage and accepts old status reports", () => {
    const report = new DataView(new ArrayBuffer(40));
    expect(status(report).coreTemperatureSensorMv).toBeNull();
    report.setUint16(24, 625, true);
    expect(status(report).coreTemperatureSensorMv).toBe(625);
  });

  it("decodes the calibration device ID and ignores missing flash IDs", () => {
    const caps = new Uint8Array(16);
    expect(temperatureDeviceId(caps)).toBeNull();
    caps.fill(255, 8);
    expect(temperatureDeviceId(caps)).toBeNull();
    caps.set([0, 3, 6, 9, 12, 15, 18, 21], 8);
    expect(temperatureDeviceId(caps)).toBe("000306090c0f1215");
  });

  it("rejects out-of-bounds scan counts and malformed slots length", () => {
    expect(() => scan(new Uint8Array(126).fill(9))).toThrow(/数量/);
    expect(() => slots(new Uint8Array(10))).toThrow(/长度/);
  });
});
