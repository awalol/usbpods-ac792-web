import {
  argbFromHex,
  Hct,
  hexFromArgb,
  MaterialDynamicColors,
  SchemeTonalSpot,
} from "@material/material-color-utilities";

export type ThemeMode = "system" | "light" | "dark";

export interface SeedPreset {
  id: string;
  label: string;
  hex: string;
}

export const SEED_PRESETS: readonly SeedPreset[] = [
  { id: "google-blue", label: "Google 蓝", hex: "#1A73E8" },
  { id: "indigo", label: "深靛蓝", hex: "#4355B9" },
  { id: "teal", label: "青碧色", hex: "#006A6A" },
  { id: "forest", label: "松林绿", hex: "#2E6C36" },
  { id: "plum", label: "紫罗兰", hex: "#7C4DFF" },
  { id: "terracotta", label: "暖陶橙", hex: "#B35022" },
] as const;

export const DEFAULT_SEED_HEX = SEED_PRESETS[0].hex;

const COLOR_ROLES = [
  ["primary", MaterialDynamicColors.primary],
  ["on-primary", MaterialDynamicColors.onPrimary],
  ["primary-container", MaterialDynamicColors.primaryContainer],
  ["on-primary-container", MaterialDynamicColors.onPrimaryContainer],
  ["inverse-primary", MaterialDynamicColors.inversePrimary],
  ["secondary", MaterialDynamicColors.secondary],
  ["on-secondary", MaterialDynamicColors.onSecondary],
  ["secondary-container", MaterialDynamicColors.secondaryContainer],
  ["on-secondary-container", MaterialDynamicColors.onSecondaryContainer],
  ["tertiary", MaterialDynamicColors.tertiary],
  ["on-tertiary", MaterialDynamicColors.onTertiary],
  ["tertiary-container", MaterialDynamicColors.tertiaryContainer],
  ["on-tertiary-container", MaterialDynamicColors.onTertiaryContainer],
  ["error", MaterialDynamicColors.error],
  ["on-error", MaterialDynamicColors.onError],
  ["error-container", MaterialDynamicColors.errorContainer],
  ["on-error-container", MaterialDynamicColors.onErrorContainer],
  ["background", MaterialDynamicColors.background],
  ["on-background", MaterialDynamicColors.onBackground],
  ["surface", MaterialDynamicColors.surface],
  ["surface-dim", MaterialDynamicColors.surfaceDim],
  ["surface-bright", MaterialDynamicColors.surfaceBright],
  ["surface-container-lowest", MaterialDynamicColors.surfaceContainerLowest],
  ["surface-container-low", MaterialDynamicColors.surfaceContainerLow],
  ["surface-container", MaterialDynamicColors.surfaceContainer],
  ["surface-container-high", MaterialDynamicColors.surfaceContainerHigh],
  ["surface-container-highest", MaterialDynamicColors.surfaceContainerHighest],
  ["on-surface", MaterialDynamicColors.onSurface],
  ["surface-variant", MaterialDynamicColors.surfaceVariant],
  ["on-surface-variant", MaterialDynamicColors.onSurfaceVariant],
  ["outline", MaterialDynamicColors.outline],
  ["outline-variant", MaterialDynamicColors.outlineVariant],
  ["inverse-surface", MaterialDynamicColors.inverseSurface],
  ["inverse-on-surface", MaterialDynamicColors.inverseOnSurface],
  ["shadow", MaterialDynamicColors.shadow],
  ["scrim", MaterialDynamicColors.scrim],
  ["surface-tint", MaterialDynamicColors.surfaceTint],
] as const;

export function generateM3ColorTokens(
  seedHex: string,
  isDark: boolean,
  contrastLevel = 0,
): Record<string, string> {
  const source = Hct.fromInt(argbFromHex(seedHex));
  const scheme = new SchemeTonalSpot(source, isDark, contrastLevel);
  const tokens: Record<string, string> = {};

  for (const [name, dynamicColor] of COLOR_ROLES) {
    tokens[`--md-sys-color-${name}`] = hexFromArgb(dynamicColor.getArgb(scheme));
  }

  return tokens;
}

export function applyM3Theme(
  seedHex: string,
  isDark: boolean,
  target: HTMLElement = document.documentElement,
): void {
  const tokens = generateM3ColorTokens(seedHex, isDark);
  for (const [cssVar, value] of Object.entries(tokens)) {
    target.style.setProperty(cssVar, value);
  }
  target.dataset.theme = isDark ? "dark" : "light";
  target.style.colorScheme = isDark ? "dark" : "light";
}
