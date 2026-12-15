import { useCallback, useEffect, useState } from "react";
import { AppShell, type NavTab } from "./components/AppShell";
import { AudioSection } from "./components/AudioSection";
import { DevicesSection } from "./components/DevicesSection";
import { DisconnectedView } from "./components/DisconnectedView";
import { Edge2Section } from "./components/Edge2Section";
import { EqualizerSection } from "./components/EqualizerSection";
import { Snackbar } from "./components/M3Controls";
import { OverviewSection } from "./components/OverviewSection";
import { SystemSection } from "./components/SystemSection";
import { useDevice } from "./device/useDevice";
import { ThemeProvider } from "./theme/ThemeContext";

function currentTab(): NavTab {
  switch (window.location.hash) {
    case "#devices": return "devices";
    case "#audio": return "audio";
    case "#eq": return "eq";
    case "#edge2": return "edge2";
    case "#system": return "system";
    default: return "overview";
  }
}

function navigate(tab: NavTab) {
  window.location.hash = tab;
}

function ConfiguratorApp() {
  const { state, controller } = useDevice();
  const [activeTab, setActiveTab] = useState<NavTab>(currentTab);
  useEffect(() => {
    const onHashChange = () => {
      setActiveTab(currentTab());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);
  const handleDismissNotice = useCallback(() => {
    controller.dismissNotice();
  }, [controller]);

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={navigate}
      deviceState={state}
      onDisconnect={() => {
        void controller.disconnect();
      }}
    >
      {!state.connected || !state.snapshot ? (
        <DisconnectedView
          state={state}
          edge2={activeTab === "edge2"}
          equalizer={activeTab === "eq"}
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
              onNavigate={navigate}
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
          {activeTab === "eq" && (
            <EqualizerSection
              report={state.snapshot.equalizer}
              sampleRate={state.snapshot.detail.rate}
              busy={state.busy}
              controller={controller}
            />
          )}
          {activeTab === "edge2" && (
            <Edge2Section
              key={state.snapshot.status.peer}
              snapshot={state.snapshot}
              busy={state.busy}
              controller={controller}
              onDevices={() => navigate("devices")}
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
