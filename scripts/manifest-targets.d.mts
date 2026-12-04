export const CHROMIUM_MIN_VERSION: string;

export function toChromiumManifest(
  manifest: Record<string, unknown>,
): Record<string, unknown>;

export function assertChromiumManifest(
  manifest: Record<string, unknown>,
  expectedVersion: string,
): void;
