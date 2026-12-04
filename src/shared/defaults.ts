import type { ExtensionSettings } from "./types";

export const DEFAULT_DISABLED_DOMAINS: readonly string[] = [
  "youtube.com",
  "youtu.be",
  "netflix.com",
  "docs.google.com",
  "figma.com",
  "twitch.tv",
  "open.spotify.com",
];

export function createDefaultSettings(): ExtensionSettings {
  return {
    enabled: true,
    scrollBehavior: "smooth",
    alignMode: "center",
    disabledDomains: [...DEFAULT_DISABLED_DOMAINS],
  };
}
