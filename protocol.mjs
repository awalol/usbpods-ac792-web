export const VID = 0x3654, PID = 0x7926;
export const codecNames = ["自动", "SBC", "AAC-LC", "LDAC", "AAC-ELD", "LHDC V5"];
export const LHDC_RATE_OP = 51;
export const LDAC_MODE_OP = 52, LDAC_QUALITY_OP = 53;
export const LHDC_MODE_OP = 54;
export const TX_POWER_AUTO = 255, TX_POWER_MAX = 10;
export const ldacQualities = ["HQ", "SQ", "MQ"];
export const ldacRateProfiles = [
  {quality:0, name:"HQ", rate44:909, rate48:990},
  {quality:1, name:"SQ", rate44:606, rate48:660},
  {quality:2, name:"MQ", rate44:303, rate48:330},
];
export function ldacBitrateKbps(quality, rate) {
  const profile=ldacRateProfiles[quality];
  return profile ? (rate===44100 ? profile.rate44 : profile.rate48) : 0;
}
export const lhdcRates = {1:256,2:400,3:500,4:900,5:1000};
export const results = ["已执行", "等待执行", "参数错误", "未实现", "设备忙", "请求失败", "蓝牙未就绪"];
export const reports = {3:40,4:16,5:80,6:126,8:241,12:16,13:64,14:36,15:147,16:63,17:76};
export const EQ_USER = 63;
export const reasons = ["", "", "SDK 缺少 AAC Source 协商与 LATM 发送接口",
  "固件构建未启用 LDAC Source",
  "缺少 pi32v2 AAC-ELD 编码库及 Source 接口",
  "固件构建未启用 LHDC V5"];
export function command(op, value = 0, extra = 0, token = 0, sessionTag = 0) {
  if (![op,value,extra].every(x => Number.isInteger(x) && x >= 0 && x <= 255))
    throw new Error("命令参数超出范围");
  const data = new Uint8Array(8);
  data[0]=op; data[1]=value; data[2]=extra;
  data[4]=sessionTag&255; data[5]=(sessionTag>>>8)&255;
  data[6]=token&255; data[7]=(token>>>8)&255;
  return data;
}
function view(data, size) {
  const d = data instanceof DataView ? data : new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (d.byteLength !== size) throw new Error(`响应长度 ${d.byteLength}，应为 ${size}`);
  return d;
}
export function hidPayload(id, data) {
  const d = data instanceof DataView ? data : new DataView(data.buffer, data.byteOffset, data.byteLength);
  const expected=reports[id]+1;
  // Windows HID APIs may return the collection's maximum Feature length,
  // padded after this report's payload. The ID and minimum size still matter.
  if(d.byteLength<expected||d.byteLength>256) throw new Error(`响应长度 ${d.byteLength}，至少应为 ${expected}`);
  if (d.getUint8(0) !== id) throw new Error("响应 report ID 不匹配");
  return new DataView(d.buffer, d.byteOffset+1, reports[id]);
}
export function text(d, offset, size) {
  const bytes = new Uint8Array(d.buffer,d.byteOffset+offset,size);
  const end = bytes.indexOf(0);
  return new TextDecoder().decode(end<0 ? bytes : bytes.subarray(0,end));
}
export function address(d, offset) {
  return Array.from({length:6},(_,i)=>d.getUint8(offset+i).toString(16).padStart(2,"0")).join(":");
}
export function temperatureDeviceId(data) {
  const d = view(data,16);
  const bytes = new Uint8Array(d.buffer,d.byteOffset+8,8);
  if (bytes.every(byte => byte === 0) || bytes.every(byte => byte === 255)) return null;
  return Array.from(bytes, byte => byte.toString(16).padStart(2,"0")).join("");
}
export function status(data) {
  const d=view(data,40), f=d.getUint8(1), us=d.getUint8(9);
  const battery=d.getUint8(8);
  const usbFormat=d.getUint32(12,true);
  const power = d.getUint8(16);
  const txPower = power === TX_POWER_AUTO ? TX_POWER_AUTO :
    power >= 1 && power <= TX_POWER_MAX + 1 ? power - 1 : null;
  return {connected:!!(f&1),streaming:!!(f&2),connecting:!!(f&4),scanning:!!(f&32),
    slot:d.getUint8(3),codec:d.getUint8(7),boot:!!(us&1),uac:us&4?1:2,
    rfSwitch:d.getUint8(4)===1 ? 0 : d.getUint8(4)===2 ? 1 : null,
    batteryPercent:(f&1) && battery<=100 ? battery : null,
    usbRate:usbFormat&0xfffff,usbBits:usbFormat>>>20,
    coreTemperatureSensorMv:d.getUint16(24,true)||null,
    txPower,
    mode:d.getUint8(10),volume:d.getUint8(11),longButton:d.getUint8(17),button:d.getUint8(18),
    ldacMode:d.getUint8(19),ldacQuality:d.getUint8(20),
    ldacBackendMask:d.getUint8(21),ldacActiveMode:d.getUint8(22),
    lhdcActiveMode:d.getUint8(23),lhdcMode:d.getUint8(26),lhdcBackendMask:d.getUint8(27),
    disabled:d.getUint8(30),edge2State:d.getUint8(31),peer:address(d,32),
    edge2Eq:d.getUint8(38)===1,hasEqualizer:d.getUint8(39)===1};
}
export function validCurve(curve) {
  const inRange = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
  return inRange(curve?.preamp, -24, 12) && Array.isArray(curve.bands) &&
    inRange(curve.bands.length, 1, 14) && curve.bands.every(b =>
      Number.isInteger(b?.frequency) && inRange(b.frequency, 20, 20000) &&
      inRange(b.q, 1 / 4096, 65535 / 4096) && inRange(b.gain, -12, 12) &&
      Number.isInteger(b.type) && inRange(b.type, 0, 13));
}

// GAIA uses big-endian fixed point, including a signed preamp in every chunk.
export function encodeCurve(curve) {
  if (!validCurve(curve)) throw new Error("请检查频率、Q 值和增益范围");
  const bytes = new Uint8Array(2 + 7 * curve.bands.length);
  const d = new DataView(bytes.buffer);
  d.setInt16(0, Math.round(curve.preamp * 60));
  curve.bands.forEach((band, i) => {
    const offset = 2 + i * 7;
    d.setUint16(offset, band.frequency);
    d.setUint16(offset + 2, Math.round(band.q * 4096));
    d.setUint8(offset + 4, band.type);
    d.setInt16(offset + 5, Math.round(band.gain * 60));
  });
  return bytes;
}

export function eqChunks(request, curve) {
  const bytes = encodeCurve(curve);
  const chunks = [];
  for (let start = 0; start < curve.bands.length; start += 7) {
    const chunk = new Uint8Array(reports[16]);
    chunk.set(request);
    chunk[3] = start;
    chunk.set(bytes.subarray(0, 2), 8);
    chunk.set(bytes.subarray(2 + start * 7, 2 + (start + 7) * 7), 10);
    chunks.push(chunk);
  }
  return chunks;
}

function decodeCurve(d, start, count) {
  return {
    preamp: d.getInt16(start) / 60,
    bands: Array.from({length: count}, (_, i) => {
      const offset = start + 2 + 7 * i;
      return {
        frequency: d.getUint16(offset), q: d.getUint16(offset + 2) / 4096,
        type: d.getUint8(offset + 4), gain: d.getInt16(offset + 5) / 60,
      };
    }),
  };
}

export function validEqualizer(curve) {
  return validCurve(curve) && curve.bands.length === 10 &&
    curve.bands.every(b => b.type <= 2 && b.q >= 0.1 && b.q <= 10);
}

export function equalizer(data) {
  const d = view(data, reports[17]);
  const curve = decodeCurve(d, 4, 10);
  if (d.getUint8(0) !== 1 || d.getUint8(1) > 1 || d.getUint8(2) !== 10 || !validEqualizer(curve)) {
    throw new Error("USBPods 通用调音报告异常");
  }
  return {enabled: Boolean(d.getUint8(1)), error: Boolean(d.getUint8(3)), curve};
}

export function edge2Eq(data) {
  const d = view(data, reports[15]);
  if (d.getUint8(0) !== 1) throw new Error("不兼容的 EDGE 2 调音报告版本");
  const header = {
    result: d.getUint8(1), token: d.getUint16(2, true), peer: address(d, 4),
    action: d.getUint8(10),
  };
  if (header.result !== 0) return header;
  const count = d.getUint8(11), active = d.getUint8(45), bands = d.getUint8(46);
  if (count < 1 || count > 33 || bands > 14) throw new Error("耳机调音参数数量异常");
  const presets = Array.from({length: count}, (_, i) => d.getUint8(12 + i));
  if (new Set(presets).size !== count || !presets.includes(active) ||
      presets.some(id => id > 31 && id !== EQ_USER) || (bands && !presets.includes(EQ_USER))) {
    throw new Error("耳机预设列表异常");
  }
  const curve = bands ? decodeCurve(d, 47, bands) : null;
  if (curve && !validCurve(curve)) throw new Error("耳机调音参数超出范围");
  return {...header, tuning: {presets, active, curve}};
}
export function edge2(data) {
  const d = view(data, reports[14]);
  if (d.getUint8(0) !== 1) throw new Error("不兼容的 EDGE 2 报告版本");
  const value = (offset, max) => {
    const n = d.getUint8(offset);
    return n <= max ? n : null;
  };
  return {
    result: d.getUint8(1), token: d.getUint16(2, true), peer: address(d, 4),
    battery: value(10, 100), mode: value(11, 4), prompts: value(12, 1),
    volume: value(13, 100), wear: value(14, 1), dual: value(15, 1),
    ldac: value(16, 1), lhdc: value(17, 1), firmware: text(d, 19, 16),
    action: d.getUint8(35),
  };
}
export function detail(data) {
  const d=view(data,64);
  if(d.getUint8(0)!==1) throw new Error("不兼容的 AC792 扩展版本");
  const lhdcRate=d.getUint8(62);
  const lhdcMaxRate=d.getUint8(63);
  return {result:d.getUint8(1),op:d.getUint8(2),preference:d.getUint8(3),supported:d.getUint8(4),
    disabled:d.getUint8(5),actual:d.getUint8(6),flags:d.getUint8(7),rate:d.getUint32(8,true),
    bits:d.getUint8(6) ? (d.getUint8(7)&128 ? 24 : 16) : 0,
    bitrate:d.getUint32(12,true),generation:d.getUint32(16,true),packets:d.getUint32(20,true),
    busy:d.getUint32(24,true),overflow:d.getUint32(28,true),revision:d.getUint32(32,true),
    saved:d.getUint32(36,true),token:d.getUint16(40,true),queued:d.getUint8(42),fallback:!!d.getUint8(43),
    nativeResult:d.getInt32(44,true),channels:d.getUint16(48,true),mode:d.getUint8(50),
    bitpool:d.getUint8(51),nchannels:d.getUint8(52),blocks:d.getUint8(53),subbands:d.getUint8(54),
    allocation:d.getUint8(55),frameSamples:d.getUint16(56,true),negotiationPreference:d.getUint8(58),
    timeout:!!d.getUint8(59),attempts:d.getUint8(60),encrypted:!!d.getUint8(61),
    lhdcRate:lhdcRates[lhdcRate]?lhdcRate:0,
    lhdcMaxRate:lhdcRates[lhdcRate] ? (lhdcRates[lhdcMaxRate] ? lhdcMaxRate : 2) : 0};
}
export function codecParameters(detail) {
  const {actual, mode, bitpool, blocks, subbands, frameSamples}=detail;
  if(!actual||!frameSamples) return "";
  const frame=`samples/frame=${frameSamples}`;
  return actual===1?`SBC mode=${mode} bitpool=${bitpool} blocks=${blocks} subbands=${subbands} ${frame}`:frame;
}
export function slots(data) {
  const d=view(data,80);
  return Array.from({length:2},(_,i)=>{const o=1+i*39;return {slot:i+1,valid:d.getUint8(o)===1,
    address:address(d,o+1),name:text(d,o+7,32)}});
}
export function scan(data) {
  const d=view(data,126), n=d.getUint8(0);
  if(n>4) throw new Error("扫描结果数量非法");
  return Array.from({length:n},(_,i)=>{const o=1+i*31;return {index:i,address:address(d,o),
    rssi:d.getInt8(o+6),name:text(d,o+7,24)}});
}
export function hidTransport(device) {
  return {raw:device, async open(){if(!device.opened) await device.open()},
    async get(id){return hidPayload(id, await device.receiveFeatureReport(id))},
    async set(data,id=2){await device.sendFeatureReport(id,data)},
    async close(){if(device.opened) await device.close()}};
}
export function usbTransport(device) {
  let itf;
  return {raw:device, async open(){
    if(!device.opened) await device.open();
    if(!device.configuration) await device.selectConfiguration(1);
    const found=device.configuration.interfaces.find(i=>i.alternates.some(a=>a.interfaceClass===255&&a.endpoints.length===0));
    if(!found) throw new Error("找不到 WebUSB 配置接口");
    itf=found.interfaceNumber; await device.claimInterface(itf);
  }, async get(id){
    const r=await device.controlTransferIn({requestType:"vendor",recipient:"interface",request:16,value:id,index:itf},reports[id]);
    if(r.status!=="ok"||!r.data) throw new Error("WebUSB 读取失败："+r.status);
    return view(r.data,reports[id]);
  },async set(data,id=2){
    const r=await device.controlTransferOut({requestType:"vendor",recipient:"interface",request:17,value:id,index:itf},data);
    if(r.status!=="ok") throw new Error("WebUSB 写入失败："+r.status);
  },async close(){try{if(itf!==undefined) await device.releaseInterface(itf)}finally{if(device.opened)await device.close()}}};
}
