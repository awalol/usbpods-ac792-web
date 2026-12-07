import { describe, expect, it } from "vitest";
import {
  codecParameters,
  command,
  detail,
  hidPayload,
  LHDC_RATE_OP,
  lhdcRates,
  scan,
  slots,
  status,
} from "../protocol.mjs";

describe("AC7925BE wire protocol", () => {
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

  it("rejects out-of-bounds scan counts and malformed slots length", () => {
    expect(() => scan(new Uint8Array(126).fill(9))).toThrow(/数量/);
    expect(() => slots(new Uint8Array(10))).toThrow(/长度/);
  });
});
