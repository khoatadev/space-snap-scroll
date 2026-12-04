import { createDefaultSettings } from "./defaults";
import {
  type AlignModeSetting,
  type ExtensionSettings,
  type ScrollBehaviorSetting,
  SETTINGS_KEY,
} from "./types";
import { type WebExtApi, getWebExt } from "./webext";

/**
 * Lowercases a hostname and strips a leading `www.` and trailing dot.
 */
export function normalizeDomain(hostname: string): string {
  return hostname
    .trim()
    .toLowerCase()
    .replace(/\.$/, "")
    .replace(/^www\./, "");
}

/**
 * Extracts a normalized hostname from an http(s) URL; returns null for
 * system pages (`about:*`, `moz-extension://*`, `chrome://*`) or invalid URLs.
 */
export function getHttpHostname(url: string | undefined): string | null {
  if (url === undefined) {
    return null;
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    const host = normalizeDomain(parsed.hostname);
    return host === "" ? null : host;
  } catch {
    return null;
  }
}

/**
 * True when `hostname` equals `domain` or is one of its subdomains.
 */
export function matchesDomain(hostname: string, domain: string): boolean {
  const host = normalizeDomain(hostname);
  const target = normalizeDomain(domain);
  if (host === "" || target === "") {
    return false;
  }
  return host === target || host.endsWith(`.${target}`);
}

export function isDomainDisabled(
  settings: ExtensionSettings,
  hostname: string,
): boolean {
  return settings.disabledDomains.some((domain) =>
    matchesDomain(hostname, domain),
  );
}

export function isScrollingActive(
  settings: ExtensionSettings,
  hostname: string,
): boolean {
  return settings.enabled && !isDomainDisabled(settings, hostname);
}

/**
 * Returns new settings with `hostname` disabled or re-enabled. Re-enabling
 * removes every stored entry that matches the host (e.g. `youtube.com` for `m.youtube.com`).
 */
export function setDomainDisabled(
  settings: ExtensionSettings,
  hostname: string,
  disabled: boolean,
): ExtensionSettings {
  const host = normalizeDomain(hostname);
  const remaining = settings.disabledDomains.filter(
    (domain) => !matchesDomain(host, domain),
  );
  return {
    ...settings,
    disabledDomains: disabled ? [...remaining, host] : remaining,
  };
}

/**
 * Merges an untrusted stored value with defaults, discarding invalid fields.
 */
export function sanitizeSettings(raw: unknown): ExtensionSettings {
  const defaults = createDefaultSettings();
  if (typeof raw !== "object" || raw === null) {
    return defaults;
  }
  const value = raw as Record<string, unknown>;

  const scrollBehavior: ScrollBehaviorSetting =
    value["scrollBehavior"] === "smooth" || value["scrollBehavior"] === "instant"
      ? value["scrollBehavior"]
      : defaults.scrollBehavior;
  const alignMode: AlignModeSetting =
    value["alignMode"] === "center" || value["alignMode"] === "top"
      ? value["alignMode"]
      : defaults.alignMode;
  const disabledDomains = Array.isArray(value["disabledDomains"])
    ? value["disabledDomains"]
        .filter((entry): entry is string => typeof entry === "string")
        .map(normalizeDomain)
        .filter((entry) => entry !== "")
    : defaults.disabledDomains;

  return {
    enabled:
      typeof value["enabled"] === "boolean" ? value["enabled"] : defaults.enabled,
    scrollBehavior,
    alignMode,
    disabledDomains,
  };
}

export async function readSettings(
  api: WebExtApi | null = getWebExt(),
): Promise<ExtensionSettings> {
  if (api === null) {
    return createDefaultSettings();
  }
  try {
    const stored = await api.storage.local.get(SETTINGS_KEY);
    return sanitizeSettings(stored[SETTINGS_KEY]);
  } catch {
    return createDefaultSettings();
  }
}

export async function writeSettings(
  settings: ExtensionSettings,
  api: WebExtApi | null = getWebExt(),
): Promise<void> {
  if (api === null) {
    return;
  }
  await api.storage.local.set({ [SETTINGS_KEY]: settings });
}

/**
 * Subscribes to settings changes in `storage.local`; returns an unsubscribe callback.
 */
export function watchSettings(
  onChange: (settings: ExtensionSettings) => void,
  api: WebExtApi | null = getWebExt(),
): () => void {
  if (api === null) {
    return (): void => {};
  }
  const listener = (
    changes: Record<string, { newValue?: unknown }>,
    areaName: string,
  ): void => {
    if (areaName !== "local" || !(SETTINGS_KEY in changes)) {
      return;
    }
    onChange(sanitizeSettings(changes[SETTINGS_KEY]?.newValue));
  };
  api.storage.onChanged.addListener(listener);
  return (): void => {
    api.storage.onChanged.removeListener(listener);
  };
}
