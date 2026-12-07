import { useCallback, useState } from "react";
import { AppShell, type NavTab } from "./components/AppShell";
import { AudioSection } from "./components/AudioSection";
import { DevicesSection } from "./components/DevicesSection";
import { DisconnectedView } from "./components/DisconnectedView";
import { Snackbar } from "./components/M3Controls";
import { OverviewSection } from "./components/OverviewSection";
import { SystemSection } from "./components/SystemSection";
import { useDevice } from "./device/useDevice";
import { ThemeProvider } from "./theme/ThemeContext";

function ConfiguratorApp() {
  const { state, controller } = useDevice();
  const [activeTab, setActiveTab] = useState<NavTab>("overview");
  const handleDismissNotice = useCallback(() => {
    controller.dismissNotice();
  }, [controller]);

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      deviceState={state}
      onDisconnect={() => {
        void controller.disconnect();
      }}
    >
      {!state.connected || !state.snapshot ? (
        <DisconnectedView
          state={state}
          onConnectHid={() => {
            void controller.connectHid();
          }}
          onConnectUsb={() => {
            void controller.connectUsb();
          }}
          onStartDemo={() => {
            void controller.startDemoMode();
          }}
        />
      ) : (
        <>
          {activeTab === "overview" && (
            <OverviewSection
              snapshot={state.snapshot}
              busy={state.busy}
              demo={state.transportKind === "demo"}
              controller={controller}
              onNavigate={setActiveTab}
            />
          )}
          {activeTab === "devices" && (
            <DevicesSection
              snapshot={state.snapshot}
              busy={state.busy}
              controller={controller}
            />
          )}
          {activeTab === "audio" && (
            <AudioSection
              snapshot={state.snapshot}
              busy={state.busy}
              controller={controller}
            />
          )}
          {activeTab === "system" && (
            <SystemSection
              snapshot={state.snapshot}
              busy={state.busy}
              demo={state.transportKind === "demo"}
              controller={controller}
            />
          )}
        </>
      )}

      <Snackbar
        noticeId={state.notice?.id}
        message={state.notice?.text ?? null}
        severity={state.notice?.severity}
        onDismiss={handleDismissNotice}
      />
    </AppShell>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ConfiguratorApp />
    </ThemeProvider>
  );
}
