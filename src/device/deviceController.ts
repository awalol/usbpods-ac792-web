import {
  PID,
  VID,
  command,
  detail,
  edge2,
  edge2Eq,
  eqChunks,
  encodeCurve,
  equalizer,
  validEqualizer,
  type EqCurve,
  hidTransport,
  results,
  scan,
  slots,
  status,
  temperatureDeviceId,
  text,
  usbTransport,
  type DetailReport,
  type DeviceTransport,
} from "../../protocol.mjs";
import { createDemoTransport } from "./demoData";
import { EDGE2, OP, type DeviceState, type TransportKind } from "./types";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export interface DeviceControllerOptions {
  pollIntervalMs?: number;
  reconnectIntervalMs?: number;
  transactTimeoutMs?: number;
  transactStepMs?: number;
  hid?: HID;
  usb?: USB;
  locationProtocol?: string;
}

type Listener = (state: DeviceState) => void;

export class DeviceController {
  private transport: DeviceTransport | null = null;
  private transportKind: TransportKind | null = null;
  private token = 0;
  private sessionTag = 0;
  private session = 0;
  private edge2ReadStarted = false;
  private polling = false;
  private failures = 0;
  private chain: Promise<unknown> = Promise.resolve();
  private attaching = false;
  private reconnecting = false;
  private autoConnect = true;
  private preferredTransport: "hid" | "usb";
  private noticeCounter = 0;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setInterval> | null = null;
  private listeners = new Set<Listener>();
  private state: DeviceState;
  private readonly opts: Required<
    Pick<
      DeviceControllerOptions,
      "pollIntervalMs" | "reconnectIntervalMs" | "transactTimeoutMs" | "transactStepMs"
    >
  >;
  private readonly hidApi?: HID;
  private readonly usbApi?: USB;
  private readonly onHardwareDisconnect: (event: Event) => void;

  constructor(options: DeviceControllerOptions = {}) {
    this.opts = {
      pollIntervalMs: options.pollIntervalMs ?? 1000,
      reconnectIntervalMs: options.reconnectIntervalMs ?? 2000,
      transactTimeoutMs: options.transactTimeoutMs ?? 3500,
      transactStepMs: options.transactStepMs ?? 60,
    };

    const nav = typeof navigator !== "undefined" ? navigator : undefined;
    this.hidApi = options.hid ?? nav?.hid;
    this.usbApi = options.usb ?? nav?.usb;
    const protocol =
      options.locationProtocol ??
      (typeof location !== "undefined" ? location.protocol : "http:");
    const isFileProtocol = protocol === "file:";

    this.preferredTransport = this.hidApi ? "hid" : "usb";

    const initialStatus = isFileProtocol
      ? "请通过本地 HTTP 服务打开本页面，例如运行 pnpm dev 或 python -m http.server。"
      : this.hidApi || this.usbApi
        ? "请连接 USBPods AC7925BE，并允许浏览器访问配置接口。"
        : "当前浏览器不支持 WebHID 或 WebUSB，请使用 Chrome 或 Edge 从 localhost / HTTPS 打开。";

    this.state = {
      connected: false,
      attaching: false,
      busy: false,
      transportKind: null,
      snapshot: null,
      statusText: initialStatus,
      notice: null,
      hasHid: Boolean(this.hidApi),
      hasUsb: Boolean(this.usbApi),
      isFileProtocol,
    };

    this.onHardwareDisconnect = (event: Event) => {
      const disconnectedDevice = (event as Event & { device?: unknown }).device;
      if (this.transport && this.transport.raw === disconnectedDevice) {
        this.detach("USBPods 已拔出", "info");
      }
    };
  }

  getState(): DeviceState {
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  start(): void {
    this.hidApi?.addEventListener("disconnect", this.onHardwareDisconnect);
    this.usbApi?.addEventListener("disconnect", this.onHardwareDisconnect);
    this.pollTimer = setInterval(() => {
      if (!this.state.busy) void this.poll();
    }, this.opts.pollIntervalMs);
    this.reconnectTimer = setInterval(() => {
      void this.reconnect();
    }, this.opts.reconnectIntervalMs);
    void this.reconnect();
  }

  stop(): void {
    if (this.pollTimer !== null) clearInterval(this.pollTimer);
    if (this.reconnectTimer !== null) clearInterval(this.reconnectTimer);
    this.pollTimer = null;
    this.reconnectTimer = null;
    this.hidApi?.removeEventListener("disconnect", this.onHardwareDisconnect);
    this.usbApi?.removeEventListener("disconnect", this.onHardwareDisconnect);
  }

  dismissNotice(): void {
    if (this.state.notice) {
      this.patch({ notice: null });
    }
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  private patch(partial: Partial<DeviceState>): void {
    this.state = { ...this.state, ...partial };
    this.emit();
  }

  private notify(msg: string, severity: "info" | "error" = "info"): void {
    this.noticeCounter += 1;
    this.patch({
      statusText: msg,
      notice: { id: this.noticeCounter, text: msg, severity },
    });
  }

  private matchesDevice(d: { vendorId: number; productId: number }): boolean {
    return d.vendorId === VID && d.productId === PID;
  }

  private detach(reason?: string, severity: "info" | "error" = "info"): void {
    this.session += 1;
    this.edge2ReadStarted = false;
    this.transport = null;
    this.transportKind = null;
    this.chain = Promise.resolve();
    this.failures = 0;

    this.patch({
      connected: false,
      busy: false,
      transportKind: null,
      snapshot: null,
    });

    if (reason) {
      this.notify(reason, severity);
    }
  }

  async attach(
    next: DeviceTransport,
    kind: TransportKind,
    silent = false,
  ): Promise<boolean> {
    if (this.transport || this.attaching) return false;
    this.attaching = true;
    this.patch({ attaching: true });

    try {
      await next.open();
      const caps = await next.get(12);
      if (caps.getUint8(0) !== 1 || caps.getUint8(2) !== 3) {
        throw new Error("设备未提供 AC792 配置协议");
      }
      detail(await next.get(13));
      status(await next.get(3));

      this.transport = next;
      this.transportKind = kind;
      this.session += 1;
      this.failures = 0;

      const seeds = new Uint16Array(2);
      if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
        crypto.getRandomValues(seeds);
      } else {
        seeds[0] = Math.floor(Math.random() * 65535);
        seeds[1] = Math.floor(Math.random() * 65535);
      }
      this.token = seeds[0];
      this.sessionTag = seeds[1];

      const generation = this.session;
      const versionView = await next.get(4);
      const firmwareVersion = {
        firmware: text(versionView, 2, 14),
        protocol: versionView.getUint16(0, true),
        temperatureDeviceId: temperatureDeviceId(caps),
      };
      if (generation !== this.session) return false;

      const [r3, r13, r5, r6] = await Promise.all([
        next.get(3),
        next.get(13),
        next.get(5),
        next.get(6),
      ]);
      const current = status(r3);
      const eq = current.hasEqualizer ? equalizer(await next.get(17)) : undefined;
      if (generation !== this.session) return false;

      this.patch({
        connected: true,
        transportKind: kind,
        snapshot: {
          version: firmwareVersion,
          status: current,
          equalizer: eq,
          detail: detail(r13),
          slots: slots(r5),
          scan: scan(r6),
        },
      });
      this.notify(
        kind === "demo"
          ? "已进入离线演示模式（模拟 AC7925BE 固件数据）"
          : `配置接口已连接（${kind === "hid" ? "WebHID" : "WebUSB"}）`,
      );
      return true;
    } catch (err) {
      await next.close().catch(() => {});
      const message = err instanceof Error ? err.message : String(err);
      this.detach(silent ? undefined : message, "error");
      return false;
    } finally {
      this.attaching = false;
      this.patch({ attaching: false });
    }
  }

  async connectHid(): Promise<void> {
    if (!this.hidApi) return;
    this.autoConnect = false;
    try {
      const devices = await this.hidApi.requestDevice({
        filters: [{ vendorId: VID, productId: PID, usagePage: 0xff00 }],
      });
      const picked = devices[0];
      if (picked) {
        this.preferredTransport = "hid";
        this.autoConnect = true;
        await this.attach(hidTransport(picked), "hid");
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.notify(message, "error");
    }
  }

  async connectUsb(): Promise<void> {
    if (!this.usbApi) return;
    this.autoConnect = false;
    try {
      const picked = await this.usbApi.requestDevice({
        filters: [{ vendorId: VID, productId: PID }],
      });
      if (picked) {
        this.preferredTransport = "usb";
        this.autoConnect = true;
        await this.attach(usbTransport(picked), "usb");
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.notify(message, "error");
    }
  }

  async startDemoMode(): Promise<void> {
    this.autoConnect = false;
    await this.attach(createDemoTransport(), "demo");
  }

  async disconnect(): Promise<void> {
    this.autoConnect = false;
    const current = this.transport;
    const wasDemo = this.transportKind === "demo";
    this.detach(wasDemo ? "已退出演示模式" : "已关闭配置连接", "info");
    await current?.close().catch(() => {});
  }

  async reconnect(): Promise<void> {
    if (!this.autoConnect || this.transport || this.attaching || this.reconnecting) {
      return;
    }
    this.reconnecting = true;
    try {
      if (this.preferredTransport === "hid" && this.hidApi) {
        const candidates = (await this.hidApi.getDevices())
          .filter((d) => this.matchesDevice(d))
          .reverse();
        for (const raw of candidates) {
          if (!this.autoConnect || this.transport) break;
          await this.attach(hidTransport(raw), "hid", true);
        }
      } else if (this.preferredTransport === "usb" && this.usbApi) {
        const candidates = (await this.usbApi.getDevices())
          .filter((d) => this.matchesDevice(d))
          .reverse();
        for (const raw of candidates) {
          if (!this.autoConnect || this.transport) break;
          await this.attach(usbTransport(raw), "usb", true);
        }
      }
    } catch {
      // Stale grant is retried silently without opening permission picker.
    } finally {
      this.reconnecting = false;
    }
  }

  async poll(): Promise<void> {
    if (!this.transport || this.polling) return;
    this.polling = true;
    const owner = this.transport;
    const generation = this.session;

    try {
      const r3 = await owner.get(3);
      const r13 = await owner.get(13);
      const r5 = await owner.get(5);
      const r6 = await owner.get(6);
      const current = status(r3);
      const eq = current.hasEqualizer ? equalizer(await owner.get(17)) : undefined;
      if (generation !== this.session || !this.state.snapshot) return;

      this.failures = 0;
      const previous = this.state.snapshot;
      const sameHeadset = current.edge2State === 2 && current.peer === previous.status.peer;
      if (!sameHeadset) this.edge2ReadStarted = false;
      this.patch({
        snapshot: {
          version: previous.version,
          status: current,
          equalizer: eq,
          edge2: sameHeadset ? previous.edge2 : undefined,
          tuning: sameHeadset && current.edge2Eq ? previous.tuning : undefined,
          detail: detail(r13),
          slots: slots(r5),
          scan: scan(r6),
        },
      });
    } catch (err) {
      if (generation === this.session && ++this.failures >= 3) {
        const message = err instanceof Error ? err.message : String(err);
        this.detach(`配置连接失效：${message}。可重新连接。`, "error");
      }
    } finally {
      this.polling = false;
    }
  }

  async readEdge2Once(): Promise<void> {
    const snapshot = this.state.snapshot;
    if (snapshot?.status.edge2State !== 2 || this.edge2ReadStarted) return;

    // Claim the attempt before queuing commands, including failed reads and remounts.
    this.edge2ReadStarted = true;
    const reads = [];
    if (!snapshot.edge2) reads.push(this.send(OP.EDGE2, EDGE2.refresh, 0, false, ""));
    if (snapshot.status.edge2Eq && !snapshot.tuning) {
      reads.push(this.send(OP.EDGE2, EDGE2.eqRead, 0, false, ""));
    }
    // send serializes the two independent reports and surfaces errors in the UI.
    await Promise.allSettled(reads);
  }

  private async waitForEdge2(owner: DeviceTransport, token: number, action: number, peer: string) {
    // Opening RFCOMM and reading optional features can take several seconds.
    const tuning = action >= EDGE2.eqRead;
    const deadline = Date.now() + (tuning ? 25000 : 15000);
    const generation = this.session;
    while (Date.now() < deadline && generation === this.session) {
      const reply = tuning ? edge2Eq(await owner.get(15)) : edge2(await owner.get(14));
      const snapshot = this.state.snapshot;
      if (generation !== this.session || snapshot?.status.peer !== peer ||
          snapshot.status.edge2State !== 2 || reply.peer !== peer) {
        throw new Error("EDGE 2 连接已更换，请重新读取");
      }
      if (reply.token !== token || reply.action !== action) {
        throw new Error("EDGE 2 操作已被其他请求替换，请重新读取");
      }
      if (reply.result !== 1) {
        if (tuning) {
          if (reply.result !== 0 || !("tuning" in reply) || !reply.tuning) {
            throw new Error(action === EDGE2.eqRead
              ? "未读到耳机调音配置，请重新读取"
              : "耳机未确认调音设置，请重新读取后检查");
          }
          this.patch({ snapshot: { ...snapshot, tuning: reply.tuning } });
          return;
        }
        if (!("battery" in reply)) throw new Error("耳机报告类型错误");
        this.patch({ snapshot: { ...snapshot, edge2: reply.result === 0 ? reply : undefined } });
        if (reply.result !== 0) {
          throw new Error("未能确认 EDGE 2 设置，请关闭手机端水月雨应用后重新读取");
        }
        return;
      }
      await wait(this.opts.transactStepMs);
    }
    throw new Error("EDGE 2 回读超时，请重新读取");
  }

  private async transact(
    op: number,
    value = 0,
    extra = 0,
    save = false,
    curve?: EqCurve,
  ): Promise<DetailReport | { submitted: true }> {
    const owner = this.transport;
    const generation = this.session;
    if (!owner) throw new Error("配置设备已断开");
    const headset = this.state.snapshot?.status;
    if (op === OP.EDGE2 && headset?.edge2State !== 2) {
      throw new Error("请先连接 MOONDROP EDGE 2 并检查 USBPods 固件版本");
    }

    this.token = (this.token % 65535) + 1;
    const expected = this.token;
    const request = command(op, value, extra, expected, this.sessionTag);
    if (op === OP.EDGE2 && value >= EDGE2.eqRead && !headset?.edge2Eq) {
      throw new Error("请更新 USBPods 固件以使用耳机调音");
    }
    if (op === OP.EQUALIZER) {
      if (!headset?.hasEqualizer) throw new Error("请更新 USBPods 固件以使用通用调音");
      if ((value !== 0 && value !== 1) || !validEqualizer(curve)) throw new Error("通用调音参数超出范围");
    }
    if (op === OP.EQUALIZER || (op === OP.EDGE2 && value === EDGE2.eqWrite)) {
      if (!curve || curve.bands.length !== extra) throw new Error("调音段数不匹配");
      for (const chunk of eqChunks(request, curve)) {
        await owner.set(chunk, 16);
        if (generation !== this.session ||
            (op === OP.EDGE2 && headset?.peer !== this.state.snapshot?.status.peer)) {
          throw new Error("设备连接已更换，请重新读取");
        }
      }
    }
    await owner.set(request);

    const deadline = Date.now() + this.opts.transactTimeoutMs;
    while (Date.now() < deadline) {
      if (this.session !== generation || this.transport !== owner) {
        if (op === OP.UPGRADE) return { submitted: true };
        throw new Error("请求期间设备已断开");
      }
      let result: DetailReport;
      try {
        result = detail(await owner.get(13));
      } catch (err) {
        if (op === OP.UPGRADE) return { submitted: true };
        throw err;
      }
      if (generation !== this.session && op === OP.EDGE2) throw new Error("配置连接已更换");
      if (result.token === expected && result.op === op && result.result !== 1) {
        if (result.result !== 0) {
          throw new Error(`${results[result.result] || "未知错误"} · command ${op}`);
        }
        if (op === OP.EDGE2 && headset) {
          await this.waitForEdge2(owner, expected, value, headset.peer);
        }
        if (!save || result.revision === result.saved) {
          if (op === OP.EQUALIZER && curve) {
            const eq = equalizer(await owner.get(17));
            const actual = encodeCurve(eq.curve);
            if (generation !== this.session || !this.state.snapshot ||
                eq.enabled !== Boolean(value) || encodeCurve(curve).some((b, i) => b !== actual[i])) {
              throw new Error("通用调音回读不一致，请检查设备配置");
            }
            this.patch({snapshot: {...this.state.snapshot, equalizer: eq}});
            if (eq.error) throw new Error("滤波器初始化失败，当前音频直通");
          }
          return result;
        }
      }
      await wait(this.opts.transactStepMs);
    }

    throw new Error(
      save ? "保存尚未完成，请查看设备日志" : "请求超时，请检查蓝牙日志",
    );
  }

  send(
    op: number,
    value = 0,
    extra = 0,
    save = false,
    successText?: string,
    curve?: EqCurve,
  ): Promise<DetailReport | { submitted: true }> {
    const generation = this.session;
    const requestedPeer = this.state.snapshot?.status.peer;
    const job = this.chain
      .catch(() => {})
      .then(async () => {
        if (this.session !== generation) {
          throw new Error("设备连接已更换");
        }
        if (op === OP.EDGE2 && requestedPeer !== this.state.snapshot?.status.peer) {
          throw new Error("耳机已更换，请重新读取");
        }
        this.patch({ busy: true });
        try {
          const r = await this.transact(op, value, extra, save, curve);
          const msg =
            successText ??
            (save
              ? "设置已保存到设备"
              : op === OP.UPGRADE
                ? "升级请求已提交"
                : `命令 ${op} 已执行`);
          if (generation === this.session && msg) this.notify(msg, "info");
          return r;
        } finally {
          if (generation === this.session) {
            this.patch({ busy: false });
            await this.poll();
          }
        }
      });

    this.chain = job;
    job.catch((err) => {
      if (generation === this.session) {
        const message = err instanceof Error ? err.message : String(err);
        this.notify(message, "error");
      }
    });
    return job;
  }

  async startScan(): Promise<void> {
    if (this.state.snapshot) {
      this.patch({
        snapshot: { ...this.state.snapshot, scan: [] },
      });
    }
    await this.send(OP.SCAN, 0, 0, false, "正在扫描附近蓝牙音频设备…").catch(() => {});
  }

  async enterDownloadMode(): Promise<void> {
    await this.send(OP.SAVE, 0, 0, true, "设置已保存，准备进入下载模式…");
    await this.send(
      OP.UPGRADE,
      0,
      0,
      false,
      "升级请求已提交，请确认设备进入下载模式并运行烧录命令",
    );
  }
}
