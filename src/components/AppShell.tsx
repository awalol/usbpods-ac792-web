import { useEffect, useRef, useState, type ReactNode } from "react";
import { SEED_PRESETS, type ThemeMode } from "../theme/m3Theme";
import { useTheme } from "../theme/ThemeContext";
import type { DeviceState } from "../device/types";
import { Icon } from "./Icon";
import { Button, IconButton, SegmentedButton, StatusChip } from "./M3Controls";

export type NavTab = "overview" | "devices" | "audio" | "eq" | "edge2" | "system";

const NAV_ITEMS: ReadonlyArray<{
  id: NavTab;
  label: string;
  icon: string;
}> = [
  { id: "overview", label: "概览", icon: "dashboard" },
  { id: "devices", label: "设备", icon: "devices" },
  { id: "audio", label: "编码", icon: "graphic_eq" },
  { id: "eq", label: "调音", icon: "equalizer" },
  { id: "edge2", label: "EDGE 2", icon: "headphones" },
  { id: "system", label: "设置", icon: "tune" },
];

interface AppShellProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  deviceState: DeviceState;
  onDisconnect: () => void;
  children: ReactNode;
}

export function AppShell({
  activeTab,
  onSelectTab,
  deviceState,
  onDisconnect,
  children,
}: AppShellProps) {
  const { mode, resolvedDark, seedHex, setMode, setSeedHex } = useTheme();
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!themeMenuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(event.target as Node)
      ) {
        setThemeMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setThemeMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [themeMenuOpen]);

  const showNav = deviceState.connected;

  return (
    <div className="app-shell">
      {showNav && (
        <aside className="app-rail" aria-label="主导航">
          <div className="app-rail__brand" title="USBPods AC7925BE">
            <Icon name="bluetooth_audio" size="lg" filled />
          </div>
          <nav className="app-rail__nav">
            {NAV_ITEMS.map((item) => {
              const active = item.id === activeTab;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`app-nav-item ${active ? "app-nav-item--active" : ""}`}
                  aria-current={active ? "page" : undefined}
                  onClick={() => onSelectTab(item.id)}
                >
                  <span className="app-nav-item__pill">
                    <Icon name={item.icon} filled={active} />
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>
      )}

      <div className="app-main">
        <header className="app-topbar">
          <div className="app-topbar__title-group">
            {!showNav && (
              <Icon
                name="bluetooth_audio"
                filled
                style={{ color: "var(--md-sys-color-primary)" }}
              />
            )}
            <div>
              <h1 className="app-topbar__title">USBPods · AC7925BE</h1>
              {deviceState.snapshot && (
                <div className="app-topbar__subtitle md-mono">
                  固件 {deviceState.snapshot.version.firmware} · protocol{" "}
                  {deviceState.snapshot.version.protocol}
                </div>
              )}
            </div>
          </div>

          <div className="app-topbar__actions">
            {deviceState.connected && deviceState.transportKind && (
              <>
                <StatusChip
                  icon={
                    deviceState.transportKind === "demo"
                      ? "science"
                      : "usb"
                  }
                  tone={
                    deviceState.transportKind === "demo"
                      ? "tertiary"
                      : "primary"
                  }
                >
                  {deviceState.transportKind === "demo"
                    ? "演示模式"
                    : deviceState.transportKind === "hid"
                      ? "WebHID"
                      : "WebUSB"}
                </StatusChip>
                <Button
                  variant="outlined"
                  compact
                  icon="link_off"
                  onClick={onDisconnect}
                >
                  {deviceState.transportKind === "demo" ? "退出演示" : "断开配置"}
                </Button>
              </>
            )}

            <div className="theme-menu-anchor" ref={popoverRef}>
              <IconButton
                icon={resolvedDark ? "dark_mode" : "light_mode"}
                label="外观与 Material 3 主题色"
                variant={themeMenuOpen ? "tonal" : "standard"}
                onClick={() => setThemeMenuOpen((prev) => !prev)}
              />
              {themeMenuOpen && (
                <div
                  className="theme-popover"
                  role="dialog"
                  aria-label="Material Design 3 外观设置"
                >
                  <div>
                    <div className="theme-popover__section-label">主题模式</div>
                    <SegmentedButton<ThemeMode>
                      ariaLabel="主题模式"
                      value={mode}
                      onChange={setMode}
                      options={[
                        { value: "system", label: "系统" },
                        { value: "light", label: "浅色" },
                        { value: "dark", label: "深色" },
                      ]}
                    />
                  </div>
                  <div>
                    <div className="theme-popover__section-label">
                      Material 3 动态配色种子
                    </div>
                    <div className="seed-swatches">
                      {SEED_PRESETS.map((preset) => {
                        const active =
                          preset.hex.toLowerCase() === seedHex.toLowerCase();
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            className={`seed-swatch ${
                              active ? "seed-swatch--active" : ""
                            }`}
                            style={{ backgroundColor: preset.hex }}
                            title={preset.label}
                            aria-label={`选择主题色：${preset.label}`}
                            aria-pressed={active}
                            onClick={() => setSeedHex(preset.hex)}
                          >
                            {active && <Icon name="check" size="sm" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="app-content">{children}</main>
      </div>

      {showNav && (
        <nav className="app-bottom-bar" aria-label="底部导航">
          {NAV_ITEMS.map((item) => {
            const active = item.id === activeTab;
            return (
              <button
                key={item.id}
                type="button"
                className={`app-nav-item ${active ? "app-nav-item--active" : ""}`}
                aria-current={active ? "page" : undefined}
                onClick={() => onSelectTab(item.id)}
              >
                <span className="app-nav-item__pill">
                  <Icon name={item.icon} filled={active} />
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
}
