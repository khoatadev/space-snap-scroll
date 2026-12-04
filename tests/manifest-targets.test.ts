import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  CHROMIUM_MIN_VERSION,
  assertChromiumManifest,
  toChromiumManifest,
} from "../scripts/manifest-targets.mjs";

const sourceManifestPath = path.resolve(process.cwd(), "public/manifest.json");

describe("toChromiumManifest", () => {
  it("removes browser_specific_settings, adds minimum_chrome_version, and preserves remaining keys", () => {
    const input = {
      manifest_version: 3,
      name: "Space Snap Scroll",
      version: "0.1.1",
      permissions: ["storage", "activeTab"],
      browser_specific_settings: {
        gecko: {
          id: "space-snap-scroll@khoatadev",
          strict_min_version: "140.0",
        },
      },
      icons: {
        "16": "icons/icon-16.png",
      },
    };

    const output = toChromiumManifest(input);

    expect(output).not.toBe(input);
    expect("browser_specific_settings" in output).toBe(false);
    expect(output.minimum_chrome_version).toBe(CHROMIUM_MIN_VERSION);
    expect(CHROMIUM_MIN_VERSION).toBe("120");
    expect(output.manifest_version).toBe(3);
    expect(output.name).toBe("Space Snap Scroll");
    expect(output.version).toBe("0.1.1");
    expect(output.permissions).toEqual(["storage", "activeTab"]);
    expect(output.icons).toEqual({ "16": "icons/icon-16.png" });
    expect(Object.keys(output)).toEqual([
      "manifest_version",
      "name",
      "version",
      "permissions",
      "icons",
      "minimum_chrome_version",
    ]);
  });

  it("does not mutate the input object", () => {
    const input = {
      manifest_version: 3,
      name: "Space Snap Scroll",
      version: "0.1.1",
      browser_specific_settings: {
        gecko: {
          id: "space-snap-scroll@khoatadev",
        },
      },
    };
    const snapshot = structuredClone(input);

    const output = toChromiumManifest(input);

    expect(input).toEqual(snapshot);
    expect("minimum_chrome_version" in input).toBe(false);
    expect("browser_specific_settings" in input).toBe(true);
    expect(output.minimum_chrome_version).toBe("120");
  });

  it("throws TypeError when input is not a plain object", () => {
    const invalidInputs: unknown[] = [
      null,
      undefined,
      "manifest",
      123,
      true,
      [],
      [{ manifest_version: 3 }],
      new Date(),
    ];

    for (const invalid of invalidInputs) {
      expect(() =>
        toChromiumManifest(invalid as Record<string, unknown>),
      ).toThrow(TypeError);
    }
  });
});

describe("public/manifest.json contract", () => {
  it("contains MV3 fields, permanent gecko id, and no background service worker", () => {
    const raw = readFileSync(sourceManifestPath, "utf8");
    const manifest = JSON.parse(raw) as Record<string, unknown>;
    const gecko = (
      manifest.browser_specific_settings as
        | { gecko?: Record<string, unknown> }
        | undefined
    )?.gecko;

    expect(manifest.manifest_version).toBe(3);
    expect(gecko?.id).toBe("space-snap-scroll@khoatadev");
    expect("background" in manifest).toBe(false);

    const chromium = toChromiumManifest(manifest);
    expect("browser_specific_settings" in chromium).toBe(false);
    expect(chromium.minimum_chrome_version).toBe("120");
    expect(chromium.version).toBe(manifest.version);
    expect("background" in chromium).toBe(false);
  });
});

describe("assertChromiumManifest", () => {
  it("passes for a valid Chromium manifest matching the expected version", () => {
    const manifest = {
      manifest_version: 3,
      name: "Space Snap Scroll",
      version: "0.1.1",
      minimum_chrome_version: "120",
    };

    expect(() => assertChromiumManifest(manifest, "0.1.1")).not.toThrow();
  });

  it("throws when version does not match expectedVersion", () => {
    const manifest = {
      version: "9.9.9",
      minimum_chrome_version: "120",
    };

    expect(() => assertChromiumManifest(manifest, "0.1.1")).toThrow(
      /Chromium manifest check failed:/,
    );
  });

  it("throws when browser_specific_settings is present", () => {
    const manifest = {
      version: "0.1.1",
      minimum_chrome_version: "120",
      browser_specific_settings: {
        gecko: { id: "space-snap-scroll@khoatadev" },
      },
    };

    expect(() => assertChromiumManifest(manifest, "0.1.1")).toThrow(
      /Chromium manifest check failed:/,
    );
  });

  it("throws when minimum_chrome_version is missing or blank", () => {
    const missing = { version: "0.1.1" };
    const blank = { version: "0.1.1", minimum_chrome_version: "  " };

    expect(() => assertChromiumManifest(missing, "0.1.1")).toThrow(
      /Chromium manifest check failed:/,
    );
    expect(() => assertChromiumManifest(blank, "0.1.1")).toThrow(
      /Chromium manifest check failed:/,
    );
  });

  it("throws when manifest is not a plain object", () => {
    expect(() =>
      assertChromiumManifest(
        null as unknown as Record<string, unknown>,
        "0.1.1",
      ),
    ).toThrow(/Chromium manifest check failed:/);
  });
});
