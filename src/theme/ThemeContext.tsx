import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  applyM3Theme,
  DEFAULT_SEED_HEX,
  SEED_PRESETS,
  type ThemeMode,
} from "./m3Theme";

const MODE_STORAGE_KEY = "usbpods.m3.themeMode";
const SEED_STORAGE_KEY = "usbpods.m3.seedHex";

interface ThemeContextValue {
  mode: ThemeMode;
  resolvedDark: boolean;
  seedHex: string;
  setMode: (mode: ThemeMode) => void;
  setSeedHex: (hex: string) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readInitialMode(): ThemeMode {
  try {
    const stored = localStorage.getItem(MODE_STORAGE_KEY);
    if (stored === "light" || stored === "dark" || stored === "system") {
      return stored;
    }
  } catch {
    // Ignore storage restriction
  }
  return "system";
}

function readInitialSeed(): string {
  try {
    const stored = localStorage.getItem(SEED_STORAGE_KEY);
    if (stored && SEED_PRESETS.some((p) => p.hex.toLowerCase() === stored.toLowerCase())) {
      return stored;
    }
  } catch {
    // Ignore storage restriction
  }
  return DEFAULT_SEED_HEX;
}

function readSystemDark(): boolean {
  return typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(readInitialMode);
  const [seedHex, setSeedHexState] = useState<string>(readInitialSeed);
  const [systemDark, setSystemDark] = useState<boolean>(readSystemDark);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    mq.addEventListener("change", listener);
    return () => mq.removeEventListener("change", listener);
  }, []);

  const resolvedDark = mode === "dark" || (mode === "system" && systemDark);

  useEffect(() => {
    applyM3Theme(seedHex, resolvedDark);
  }, [seedHex, resolvedDark]);

  const setMode = (next: ThemeMode) => {
    setModeState(next);
    try {
      localStorage.setItem(MODE_STORAGE_KEY, next);
    } catch {
      // Ignore storage restriction
    }
  };

  const setSeedHex = (next: string) => {
    setSeedHexState(next);
    try {
      localStorage.setItem(SEED_STORAGE_KEY, next);
    } catch {
      // Ignore storage restriction
    }
  };

  const value = useMemo<ThemeContextValue>(
    () => ({ mode, resolvedDark, seedHex, setMode, setSeedHex }),
    [mode, resolvedDark, seedHex],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within ThemeProvider");
  }
  return ctx;
}
