import { describe, expect, it, vi } from "vitest";
import { createSpaceKeydownHandler } from "../src/content/index";
import { DEFAULT_DISABLED_DOMAINS, createDefaultSettings } from "../src/shared/defaults";
import {
  getHttpHostname,
  isDomainDisabled,
  isScrollingActive,
  matchesDomain,
  normalizeDomain,
  readSettings,
  sanitizeSettings,
  setDomainDisabled,
  watchSettings,
  writeSettings,
} from "../src/shared/storage";
import { SETTINGS_KEY } from "../src/shared/types";
import type { StorageChangeListener, WebExtApi } from "../src/shared/webext";

function createMockApi(initial: Record<string, unknown> = {}): {
  api: WebExtApi;
  data: Record<string, unknown>;
  emit: (changes: Record<string, { newValue?: unknown }>, area?: string) => void;
  listeners: Set<StorageChangeListener>;
} {
  const data = { ...initial };
  const listeners = new Set<StorageChangeListener>();
  const api: WebExtApi = {
    storage: {
      local: {
        get: (key) => Promise.resolve(key in data ? { [key]: data[key] } : {}),
        set: (items) => {
          Object.assign(data, items);
          return Promise.resolve();
        },
      },
      onChanged: {
        addListener: (l) => listeners.add(l),
        removeListener: (l) => listeners.delete(l),
      },
    },
  };
  const emit = (
    changes: Record<string, { newValue?: unknown }>,
    area = "local",
  ): void => {
    listeners.forEach((l) => l(changes, area));
  };
  return { api, data, emit, listeners };
}

describe("default settings", () => {
  it("enables scrolling with smooth/center and the default disabled list", () => {
    const settings = createDefaultSettings();
    expect(settings).toEqual({
      enabled: true,
      scrollBehavior: "smooth",
      alignMode: "center",
      disabledDomains: [...DEFAULT_DISABLED_DOMAINS],
    });
    expect(settings.disabledDomains).toEqual([
      "youtube.com",
      "youtu.be",
      "netflix.com",
      "docs.google.com",
      "figma.com",
      "twitch.tv",
      "open.spotify.com",
    ]);
  });

  it("returns an independent copy each call", () => {
    createDefaultSettings().disabledDomains.push("x.com");
    expect(createDefaultSettings().disabledDomains).not.toContain("x.com");
  });
});

describe("domain normalization and matching", () => {
  it("lowercases and strips www and trailing dot", () => {
    expect(normalizeDomain(" WWW.Example.COM. ")).toBe("example.com");
  });

  it("matches exact domains and subdomains but not lookalikes", () => {
    expect(matchesDomain("m.youtube.com", "youtube.com")).toBe(true);
    expect(matchesDomain("www.youtube.com", "youtube.com")).toBe(true);
    expect(matchesDomain("youtube.com", "youtube.com")).toBe(true);
    expect(matchesDomain("notyoutube.com", "youtube.com")).toBe(false);
    expect(matchesDomain("youtube.com.evil.io", "youtube.com")).toBe(false);
    expect(matchesDomain("", "youtube.com")).toBe(false);
  });

  it("does not disable the parent when only a subdomain is listed", () => {
    const settings = createDefaultSettings();
    expect(isDomainDisabled(settings, "docs.google.com")).toBe(true);
    expect(isDomainDisabled(settings, "google.com")).toBe(false);
    expect(isDomainDisabled(settings, "news.ycombinator.com")).toBe(false);
  });

  it("extracts hostnames only from http(s) URLs", () => {
    expect(getHttpHostname("https://www.Reddit.com/r/x")).toBe("reddit.com");
    expect(getHttpHostname("about:debugging")).toBeNull();
    expect(getHttpHostname("moz-extension://abc/popup.html")).toBeNull();
    expect(getHttpHostname("not a url")).toBeNull();
    expect(getHttpHostname(undefined)).toBeNull();
  });

  it("reports scrolling inactive when globally or per-domain disabled", () => {
    const settings = createDefaultSettings();
    expect(isScrollingActive(settings, "example.com")).toBe(true);
    expect(isScrollingActive(settings, "youtube.com")).toBe(false);
    expect(isScrollingActive({ ...settings, enabled: false }, "example.com")).toBe(false);
  });
});

describe("toggle domain", () => {
  it("adds a normalized domain when disabling", () => {
    const next = setDomainDisabled(createDefaultSettings(), "WWW.News.com", true);
    expect(next.disabledDomains).toContain("news.com");
    expect(isDomainDisabled(next, "news.com")).toBe(true);
  });

  it("does not mutate the input", () => {
    const base = createDefaultSettings();
    setDomainDisabled(base, "news.com", true);
    expect(base.disabledDomains).not.toContain("news.com");
  });

  it("re-enabling a subdomain removes the matching parent entry", () => {
    const next = setDomainDisabled(createDefaultSettings(), "m.youtube.com", false);
    expect(next.disabledDomains).not.toContain("youtube.com");
    expect(isDomainDisabled(next, "youtube.com")).toBe(false);
  });
});

describe("sanitizeSettings", () => {
  it("falls back to defaults for invalid input", () => {
    expect(sanitizeSettings(undefined)).toEqual(createDefaultSettings());
    expect(
      sanitizeSettings({
        enabled: "yes",
        scrollBehavior: "fast",
        alignMode: 3,
        disabledDomains: "x",
      }),
    ).toEqual(createDefaultSettings());
  });

  it("keeps valid fields and normalizes domains", () => {
    expect(
      sanitizeSettings({
        enabled: false,
        scrollBehavior: "instant",
        alignMode: "top",
        disabledDomains: ["WWW.A.com", 5, ""],
      }),
    ).toEqual({
      enabled: false,
      scrollBehavior: "instant",
      alignMode: "top",
      disabledDomains: ["a.com"],
    });
  });
});

describe("storage read/write/onChanged", () => {
  it("returns defaults when nothing is stored or no API exists", async () => {
    expect(await readSettings(createMockApi().api)).toEqual(createDefaultSettings());
    expect(await readSettings(null)).toEqual(createDefaultSettings());
  });

  it("round-trips settings through storage.local", async () => {
    const { api, data } = createMockApi();
    const settings = { ...createDefaultSettings(), alignMode: "top" as const };
    await writeSettings(settings, api);
    expect(data[SETTINGS_KEY]).toEqual(settings);
    expect(await readSettings(api)).toEqual(settings);
  });

  it("notifies on local settings changes only, and unsubscribes", () => {
    const { api, emit, listeners } = createMockApi();
    const onChange = vi.fn();
    const stop = watchSettings(onChange, api);

    emit({ other: { newValue: 1 } });
    emit({ [SETTINGS_KEY]: { newValue: { enabled: false } } }, "sync");
    expect(onChange).not.toHaveBeenCalled();

    emit({ [SETTINGS_KEY]: { newValue: { enabled: false } } });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0]?.[0]).toMatchObject({ enabled: false });

    stop();
    expect(listeners.size).toBe(0);
  });
});

describe("live content handler", () => {
  function spaceEvent(): KeyboardEvent {
    return new KeyboardEvent("keydown", {
      code: "Space",
      key: " ",
      cancelable: true,
      bubbles: true,
    });
  }

  it("leaves Space untouched when the domain or extension is disabled, and resumes live", () => {
    let settings = createDefaultSettings();
    const handler = createSpaceKeydownHandler({
      hostname: "example.com",
      getSettings: () => settings,
    });

    settings = setDomainDisabled(settings, "example.com", true);
    const blocked = spaceEvent();
    handler(blocked);
    expect(blocked.defaultPrevented).toBe(false);

    settings = setDomainDisabled(settings, "example.com", false);
    const active = spaceEvent();
    handler(active);
    expect(active.defaultPrevented).toBe(true);

    settings = { ...settings, enabled: false };
    const off = spaceEvent();
    handler(off);
    expect(off.defaultPrevented).toBe(false);
  });

  it("does not intercept on default-disabled domains such as youtube.com", () => {
    const handler = createSpaceKeydownHandler({
      hostname: "www.youtube.com",
      getSettings: createDefaultSettings,
    });
    const event = spaceEvent();
    handler(event);
    expect(event.defaultPrevented).toBe(false);
  });
});
